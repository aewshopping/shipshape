// The campaign's page: the chart of the Mediterranean, slid about under the finger, with the places on it to tap, what's known of the
// one picked out under it, and Set Sail. The chart is `campaignArt.js`'s, a still picture with a clear canvas over it for all
// that moves; the places are buttons of the page, so they can be reached by keyboard and their names are the page's own letters. What
// happens at a place is game.js's business.

import { CLIMES, CORNERS_OF_MAP, SIDES_OF_MAP } from './atlas.js';
import { LAST, PLACES, WAYS, battleAt, called } from './campaign.js';
import { HEIGHT, WIDTH, drawLive, giveUp, lengthOf, paintSea, paintShips, spotOf } from './campaignArt.js';
import { squadronWords } from './muster.js';
import { freshContext, isBlank, retire } from './pixels.js';

/** Pictures a second: the water and flags, and while his fleet's under way. */
const FPS = 10;
const FPS_SAILING = 30;
/** How fast the fleet goes from place to place, pixels of art a second, and the least and most seconds it may take. */
const PACE = 75;
const SHORTEST = 1.6;
const LONGEST = 3.6;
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
  if (coast) return `${land} shore to the ${[...sides, ...corners].join(' and ')}`;
  return isles ? `${land} island${isles > 1 ? 's' : ''}` : 'Open sea';
}

/** How far a campaign has come, in a few words, for the page that offers it. */
export function voyageWords(campaign) {
  if (!campaign) return 'Hunt the Armament from Cyprus to Gibraltar.';
  if (campaign.over) return 'Won: the Armament is broken.';
  const { won } = campaign;
  return `At ${called(campaign.at)}, ${won ? `${won} battle${won > 1 ? 's' : ''} won` : 'ready to sail'}.`;
}

/**
 * Show the page in `root` (the overlay) for `campaign`. `onSail()` at the tap that sets sail, `onFight(place)` once the fleet has come to
 * where it's bound, `onAnew()` to begin another campaign, and `onBack()` for the page before.
 */
export function showCampaign(root, campaign, { onSail, onFight, onAnew, onBack }) {
  root.innerHTML = `
    <div class="muster voyage">
      <header class="muster-head"><h2>Campaign</h2><button class="key anew" type="button">Start again</button></header>
      <main class="voyage-map" aria-label="The Mediterranean" tabindex="-1"><div class="voyage-sea">
        ${Object.keys(PLACES).map((k) => `<button class="place" type="button" data-place="${k}"><span></span></button>`).join('')}
      </div></main>
      <section class="voyage-about" aria-live="polite"><h3></h3><p></p></section>
      <footer class="muster-foot"><button class="key back" type="button">Back</button><button class="key main sail" type="button">Set Sail</button></footer>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const $ = (sel) => root.querySelector(sel);
  const map = $('.voyage-map'), sea = $('.voyage-sea'), sail = $('.sail'), anew = $('.anew');
  const next = campaign.next, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const live = freshContext(WIDTH, HEIGHT), ships = paintShips();
  sea.prepend(...[seaChart(), live?.canvas].filter(Boolean));

  let chosen = next.length === 1 ? next[0] : null; // (one way on: there's nothing to choose)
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

  /** Say what's known of the place picked out, or how the hunt stands. */
  const tell = () => {
    const place = PLACES[chosen ?? campaign.at], about = $('.voyage-about p');
    $('.voyage-about h3').textContent = campaign.over ? 'Victory!' : place.name;
    const lines = [];
    if (campaign.over) lines.push('The Armament is broken at Gibraltar, and the Nile is avenged.');
    else if (!chosen) {
      lines.push(campaign.won ? `Yours. The Armament ${campaign.armament === LAST ? 'waits' : 'was last seen'} off ${called(campaign.armament)}.`
        : 'The Armament has beaten Nelson at the Nile, and sails for Gibraltar. Hunt it down.');
    } else {
      const { weather, wind, maps, terrain, ships: { enemy } } = battleAt(chosen, campaign.seed);
      const what = document.createElement('b');
      what.textContent = `${chosen === LAST ? 'The Armament' : 'French'}: ${squadronWords(enemy)}`;
      lines.push(what, [landWords(maps[terrain]), weather === 'night' ? 'by night' : '', wind ? 'a wind blowing' : ''].filter(Boolean).join(', '));
    }
    about.replaceChildren(...lines.flatMap((l, i) => (i ? [document.createElement('br'), l] : [l])));
    sail.textContent = campaign.over ? 'New campaign' : sailing ? 'Under way' : 'Set Sail';
    sail.disabled = !campaign.over && (!chosen || !!sailing);
    for (const b of sea.querySelectorAll('.place')) {
      const k = b.dataset.place, on = next.includes(k);
      b.disabled = !on || !!sailing;
      b.classList.toggle('next', on);
      b.classList.toggle('gone', !on && !campaign.log.includes(k) && PLACES[k].leg <= campaign.won + 1);
      b.setAttribute('aria-pressed', String(k === chosen));
      b.setAttribute('aria-label', PLACES[k].name + (campaign.log.includes(k) ? ', yours' : on ? '' : ', out of reach'));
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
      if (sailing.s >= sailing.length) { leave(() => onFight(chosen)); return; }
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
    const [[a, b], [c, d]] = [spotOf(campaign.at), spotOf(chosen)];
    centre((a + c * 2) / 3, (b + d * 2) / 3, smooth);
  };
  // (Setting sail on a phone fills its screen, so the page may change size with the fleet under way.)
  const resized = () => { size(); if (sailing) lookAhead(false); else lookOn(); };
  window.addEventListener('resize', resized);

  sea.addEventListener('click', (e) => {
    const b = e.target.closest('.place');
    if (!b || slid || sailing) return;
    chosen = b.dataset.place;
    tell();
    draw(performance.now() / 1000);
  });
  sail.addEventListener('click', () => {
    if (campaign.over) { leave(onAnew); return; }
    if (sailing || !chosen) return;
    onSail();
    const way = WAYS.find((w) => w.from === campaign.at && w.to === chosen), length = lengthOf(way);
    sailing = { way, s: 0, length, speed: length / Math.max(SHORTEST, Math.min(LONGEST, length / PACE)) };
    tell();
    lookAhead(true);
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
  anew.disabled = !campaign.won;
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
