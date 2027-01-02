// The campaign's page: the chart of the Mediterranean, slid about and zoomed as the battle is (`input.js`), with the places on it to tap, what the first mate
// has heard of the one picked out under it, and Set Sail. The chart is `campaignArt.js`'s, a still picture with a clear canvas over it for all
// that moves; the places are buttons of the page, so they can be reached by keyboard and their names are the page's own letters. What
// happens at a place is game.js's business.

import { PAUSE, PLACES, battleAt, beyond, called } from './campaign.js';
import { HEIGHT, WIDTH, drawLive, giveUp, lengthOf, paintSea, paintShips, spotOf } from './campaignArt.js';
import { CAPTAINS } from './captains.js';
import { PlanInput } from './input.js';
import { FACE, faceOf } from './portraits.js';
import { goalWords } from './staged.js';
import { hintOf } from './story.js';
import { WayOut } from './wayout.js';
import { ART_MAX, ART_UNIT, freshContext, isBlank, retire, settleScale } from './pixels.js';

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
/** How near a tap must fall to a place to pick it out, in CSS pixels. */
const FINGER = 32;
/** Under this many CSS pixels to a pixel of art there's no room for the names, but for where he lies and the place picked out. */
const NAMED = 0.8;
/** Seconds after the last pinch or turn of the wheel before the zoom settles on a crisp one, and how quickly the chart goes where it's sent (a second). */
const SETTLE = 0.2;
const QUICK = 9;
/** Letters a second the first mate speaks of a place at, and the seconds between the beats of his jaw. */
const TALK = 60;
const JAW = 0.13;

let painted = null;
/** The zoom the player last left the chart at, or null till he's changed it. */
let zoomed = null;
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

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How far a campaign has come, in a few words, for the page that offers it. */
export function voyageWords(campaign) {
  if (!campaign) return 'Beaten at the Nile, race the Armament to Gibraltar.';
  if (campaign.over) return 'Won: Nelson is free.';
  if (campaign.lost) return campaign.fleet.length ? 'Lost: the Armament has Gibraltar.' : 'Lost: you have no ships left.';
  return `At ${called(campaign.at)}: ${plural(campaign.fleet.length, 'ship')}, ${plural(campaign.men.length, 'sailor')}.`;
}

/** What a battle's about, in a line, and what wins it, if it isn't beating them all (but where that would give away what's to come). */
export const pageWords = ({ word, goal, out }) => [word, goal && !goal.away ? `To win: ${goalWords(goal, WayOut.words(out)).replace(/^./, (c) => c.toLowerCase())}.` : ''].filter(Boolean).join(' ');

/** What's to be replaced in the fleet, in words: "3 guns, 1 mast", or nothing. */
const hurtWords = ({ guns, masts, boats }) => [guns ? plural(guns, 'gun') : '', masts ? plural(masts, 'mast') : '', boats ? plural(boats, 'boat') : ''].filter(Boolean).join(', ');

/** Where to go once the Armament's beaten. */
const ON = 'Now for Toulon, and Nelson.';

/** What came of the last turn, in a line or two; before the first, how the story stands. */
function newsOf({ news, beaten, left, log, bound }) {
  if (!news) return 'A French sloop has followed the Nimble to Cyprus.';
  const { outcome, met, lost, taken = [], freed, joined = [], joins, down = [], sent = [], back = [], behind = 0 } = news, nameOf = (key) => CAPTAINS[key].name;
  if (outcome === 'again') return 'Beaten off. Your ship is as she was: try again.';
  if (outcome === 'off' && met) return 'You got clear of the Armament, with all your ships.';
  if (outcome === 'off') return 'You broke off the battle. The turn is lost.';
  if (outcome === 'mended') return 'Every gun and mast is replaced.';
  if (outcome === 'come') return beaten ? ON : left ? 'Wait for the Armament here, beside the batteries. Your fleet will be repaired.' : '';
  if (outcome === 'waited') return '';
  const mourned = down.length ? ` ${down.map(nameOf).join(' and ')} ${down.length > 1 ? 'are' : 'is'} lost.` : '';
  const lagging = behind ? ` ${plural(behind, 'ship')} left behind, now the French’s.` : '';
  if (outcome === 'lost') return `Beaten: every ship that sailed is lost.${lagging}${mourned}${met ? ' The Armament sails on.' : ''}`;
  // (Which ships they are, if there aren't too many to say.)
  const named = taken.every((s) => s.name) && taken.length < 4 ? taken.map((s) => `the ${s.name}`).join(', ').replace(/, ([^,]*)$/, ' and $1') : plural(taken.length, 'ship');
  const said = [taken.length ? `Taken: ${named}` : '', lost ? `${taken.length ? '' : 'Ships '}lost: ${lost}` : ''].filter(Boolean).join('; ') || 'No ships taken or lost';
  const round = sent.length ? ` ${sent.map((n) => `The ${n}`).join(' and ')} will meet you past the narrows.` : back.length ? ` ${back.map((n) => `The ${n}`).join(' and ')} ${back.length > 1 ? 'join' : 'joins'} you.` : '';
  return `${met && beaten ? 'The Armament is beaten! ' : outcome === 'away' ? 'Got clear. ' : ''}${said}.${lagging}${round}${freed ? ` ${freed} of Nelson’s men freed.` : ''}${joined.map((name) => ` The ${name} joins you.`).join('')}${joins ? ` ${nameOf(joins)} joins you.` : ''}${mourned}${log.length < 2 ? ` The Armament sails from the Nile in ${PAUSE} turns, for Gibraltar. Be there first.` : ''}${beaten && met ? ` ${ON}` : ''}${bound ? ` The only way on is to ${called(bound)}.` : ''}`;
}

/**
 * Show the page in `root` (the overlay) for `campaign`. `onFleet()` to look over his ships, `onSail()` at the tap that sets sail, `onFight(place)` once the fleet has come to
 * where it's bound (or the Armament has come to it), `onRepair()` and `onWait()` once the turns those take have gone by, `onAnew()` to begin another campaign, and `onBack()` for the page before.
 */
export function showCampaign(root, campaign, { onFleet, onSail, onFight, onRepair, onWait, onAnew, onBack }) {
  root.innerHTML = `
    <div class="muster voyage">
      <header class="muster-head"><h2>Campaign</h2><button class="key anew" type="button">Restart</button></header>
      <main class="voyage-map" aria-label="The Mediterranean" tabindex="-1"><div class="voyage-sea" style="--w:${WIDTH}; --h:${HEIGHT}">
        ${Object.keys(PLACES).map((k) => `<button class="place" type="button" data-place="${k}" style="--x:${spotOf(k)[0]}; --y:${spotOf(k)[1]}"><span></span></button>`).join('')}
      </div></main>
      <section class="voyage-about" aria-live="polite"><h3></h3><p class="voyage-said" hidden><span class="voyage-all"></span><span class="voyage-words" aria-hidden="true"><b></b><u></u></span></p><p class="voyage-told"></p></section>
      <footer class="muster-foot"><button class="key back" type="button">Back</button><button class="key fleet" type="button">Fleet</button><button class="key repair" type="button">Repair</button><button class="key main sail" type="button">Set Sail</button></footer>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const $ = (sel) => root.querySelector(sel);
  const map = $('.voyage-map'), sea = $('.voyage-sea'), sail = $('.sail'), fleet = $('.fleet'), repair = $('.repair'), anew = $('.anew');
  const { next } = campaign, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const live = freshContext(WIDTH, HEIGHT), ships = paintShips();
  sea.prepend(...[seaChart(), live?.canvas].filter(Boolean));
  // The first mate, who has a word to say of any place that's tapped: his face, and what he's saying, `done` letters of it so far.
  const face = freshContext(FACE, FACE), hint = { says: '', done: 0, look: '' };
  if (face) { face.canvas.className = 'voyage-face'; face.canvas.setAttribute('aria-hidden', 'true'); $('.voyage-said').prepend(face.canvas); }

  // One way on, and there's nothing to choose; but news is told first, and a tap on the place says what's there. (With the Armament upon him there's
  // no choice, and that's what is told.)
  let chosen = campaign.facing ? campaign.at : null;
  let sailing = null, open = true, asked = 0, last = 0, beat = 0;
  // What's in sight: the point of the chart in the middle of the page and its `scale` (CSS pixels to a pixel of art), and where that's going. `settling`: seconds till the zoom does, about `by`.
  const view = { x: 0, y: 0, scale: 1 }, goal = { ...view }, page = { w: 1, h: 1, pr: 1 };
  let settling = 0, by = [0, 0];

  /** The furthest out it goes: the whole chart in sight; and the nearest, as near as the battle does. */
  const least = () => Math.min(page.w / WIDTH, page.h / HEIGHT);
  const bounded = (scale) => Math.max(least(), Math.min(ART_MAX, scale));
  /** The nearest zoom to `scale` that draws every pixel of art alike, as the battle's settles; but nearly out to the whole chart, the whole of it. */
  const crisp = (scale) => (scale < least() * 1.15 ? least() : bounded(settleScale(scale * ART_UNIT, page.pr) / ART_UNIT));
  /** Keep the page full of chart, or the chart in the middle of the page if there's less of it. */
  const hold = (v) => {
    const within = (at, room, all) => (all * v.scale <= room ? all / 2 : Math.max(room / 2 / v.scale, Math.min(all - room / 2 / v.scale, at)));
    v.x = within(v.x, page.w, WIDTH);
    v.y = within(v.y, page.h, HEIGHT);
  };
  /** Put the chart where `view` has it. */
  const put = () => {
    hold(view);
    const { x, y, scale } = view;
    sea.style.setProperty('--s', scale);
    sea.classList.toggle('far', scale < NAMED);
    sea.classList.toggle('fine', scale * page.pr < 0.99);
    map.scrollLeft = x * scale - page.w / 2;
    map.scrollTop = y * scale - page.h / 2;
  };
  /** The page's size, and the zoom to suit it: as he left it, or else the least whole number of the screen's pixels to a pixel of art that fills the page with chart, a CSS pixel at least. */
  const size = () => {
    const pr = window.devicePixelRatio || 1;
    Object.assign(page, { w: map.clientWidth, h: map.clientHeight, pr });
    const fills = Math.max(1, Math.ceil(Math.max(page.h / HEIGHT, page.w / WIDTH) * pr) / pr);
    view.scale = goal.scale = zoomed ? crisp(zoomed) : fills;
  };
  /** Bring a point of the chart to the middle of the page. */
  const centre = (x, y, smooth = false) => {
    Object.assign(goal, { x, y });
    hold(goal);
    if (!smooth || still) { Object.assign(view, goal); put(); }
  };
  /** Zoom to `scale`, keeping what's under a point of the page (`cx`, `cy`) under it. */
  const zoomTo = (v, scale, [cx, cy]) => {
    const s = bounded(scale), k = 1 / v.scale - 1 / s;
    v.x += (cx - page.w / 2) * k;
    v.y += (cy - page.h / 2) * k;
    v.scale = s;
    hold(v);
  };
  /** Let `dt` seconds of the chart's own motion go by: its zoom settling, and on its way to where it's sent. */
  const drift = (dt) => {
    if (settling > 0 && !hand.active && (settling -= dt) <= 0) {
      zoomTo(goal, crisp(goal.scale), by);
      zoomed = goal.scale;
    }
    if (view.x === goal.x && view.y === goal.y && view.scale === goal.scale) return;
    const f = still ? 1 : 1 - Math.exp(-QUICK * dt), near = Math.hypot(goal.x - view.x, goal.y - view.y) * view.scale < 0.4 && Math.abs(goal.scale / view.scale - 1) < 0.002;
    for (const k of ['x', 'y', 'scale']) view[k] = near ? goal[k] : view[k] + (goal[k] - view[k]) * f;
    put();
  };
  /** Lay the chart so his fleet and the places it may sail to are all in sight, or the fleet and as much of the way on as there's room for. */
  const lookOn = () => {
    const pts = [campaign.at, ...next].map(spotOf), [here] = pts;
    const mid = (k, room) => {
      const lo = Math.min(...pts.map((p) => p[k])), hi = Math.max(...pts.map((p) => p[k])), half = Math.max(0, room / goal.scale / 2 - 40);
      return Math.max(here[k] - half, Math.min(here[k] + half, (lo + hi) / 2));
    };
    centre(mid(0, page.w), mid(1, page.h));
  };

  /** Have the first mate say something, a letter at a time (all at once if it's what he's said already), or, with nothing to say, be gone. */
  const mateSays = (says) => {
    if (says === hint.says) return;
    Object.assign(hint, { says, done: still ? says.length : 0, look: '' });
    $('.voyage-said').hidden = !says;
    $('.voyage-all').textContent = says && `Thomas Softy: ${says}`;
    sayOn(0);
  };
  /** ...and go on saying it for `dt` seconds more. (What's still to come is laid out already, but not seen, so no word jumps to another line.) */
  const sayOn = (dt) => {
    if (!hint.says) return;
    const was = hint.done;
    hint.done = Math.min(hint.says.length, was + dt * TALK);
    const n = Math.floor(hint.done), talk = n < hint.says.length && Math.floor(performance.now() / 1000 / JAW) % 2 === 0;
    if (was !== hint.done || !hint.look) {
      $('.voyage-words b').textContent = hint.says.slice(0, n);
      $('.voyage-words u').textContent = hint.says.slice(n);
    }
    if (face && hint.look !== `${talk}`) { hint.look = `${talk}`; face.drawImage(faceOf('softy', { talk }), 0, 0); }
  };

  /** Say what the first mate has to say of the place picked out, or how the voyage stands. Never what's there: he finds that out by sailing in (the owner's). */
  const tell = () => {
    const place = PLACES[chosen ?? campaign.at], about = $('.voyage-told');
    const done = campaign.over || campaign.lost, { facing, waiting } = campaign, comes = campaign.opening ? null : chosen && facing ? 'sure' : campaign.forecast(chosen ?? campaign.at);
    $('.voyage-about h3').textContent = campaign.over ? 'Victory!' : campaign.lost ? 'Defeat' : place.name;
    const lines = [];
    /** A line of its own colour: whose it is. */
    const mark = (cls, words) => {
      const b = document.createElement('b');
      b.className = cls;
      b.textContent = words;
      lines.push(b);
    };
    if (campaign.over) lines.push('Toulon has fallen, its fleet is yours, and Nelson is free.');
    else if (campaign.lost && !campaign.fleet.length) lines.push('Your last ship is gone, and there is nobody left to stop the Armament.');
    else if (campaign.lost) lines.push(`${campaign.fallen ? 'Gibraltar has fallen to the Armament.' : 'The Armament is at Gibraltar, and you were not there to hold it.'} Nothing now stands between it and the invasion of England.`);
    else if (!chosen) {
      const news = newsOf(campaign), hurt = hurtWords(campaign.hurt);
      if (news) lines.push(news);
      if (hurt && !waiting) mark('hurt', `${hurt} lost. Repair: 1 turn.`);
      if (comes) mark('enemy', comes === 'may' ? 'The Armament may be here next turn.' : campaign.foeAt === campaign.at ? 'The Armament is here. Stay, and it will fight you again.' : 'The Armament will be here next turn.');
    } else if (comes) mark('enemy', facing ? 'The Armament is here.' : comes === 'sure' ? 'The Armament will be here.' : 'The Armament may be here.');
    mateSays(done || !chosen ? '' : hintOf(campaign, chosen, battleAt(chosen, campaign, comes === 'sure'), comes === 'sure'));
    about.replaceChildren(...lines.flatMap((l, i) => (i ? [document.createElement('br'), l] : [l])));
    sail.textContent = done ? 'Restart' : sailing ? (sailing.way ? 'Sailing' : 'Waiting') : facing ? 'To Battle' : waiting && !chosen ? 'Wait' : 'Set Sail';
    sail.disabled = !!sailing || (!done && !waiting && !chosen);
    fleet.disabled = done || !!sailing;
    repair.disabled = !!sailing || !campaign.mendable;
    for (const b of sea.querySelectorAll('.place')) {
      const k = b.dataset.place, on = next.includes(k), here = k === campaign.at;
      b.disabled = !(on || here) || !!sailing || done; // (a tap where he lies puts the choice away)
      b.classList.toggle('next', on);
      b.classList.toggle('here', here);
      b.setAttribute('aria-pressed', String(k === chosen));
      b.setAttribute('aria-label', PLACES[k].name + (here ? ', where you are' : campaign.holds(k) ? ', yours' : on ? '' : ', out of reach'));
      b.firstChild.textContent = PLACES[k].name;
    }
  };

  const draw = (time) => {
    if (!live) return;
    const w = page.w / view.scale, h = page.h / view.scale, box = { x: Math.max(0, view.x - w / 2), y: Math.max(0, view.y - h / 2), w, h };
    drawLive(live, { campaign, chosen, ships, sailing, box, time: still ? 0 : time });
  };
  const frame = (now) => {
    if (!open) return;
    asked = requestAnimationFrame(frame);
    drift(Math.min(0.1, (now - beat) / 1000));
    beat = now;
    const dt = (now - last) / 1000;
    if (dt < 1 / (sailing ? FPS_SAILING : FPS) - 0.004) return;
    last = now;
    sayOn(Math.min(dt, 0.2));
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
    for (const g of [live, face]) if (g) g.canvas.width = g.canvas.height = 0;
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

  /** Pick a place out, or put the choice away with where he lies. */
  const choose = (place) => {
    if (sailing || campaign.facing) return;
    chosen = place === campaign.at ? null : place;
    tell();
    draw(performance.now() / 1000);
  };
  // (A finger's or a mouse's tap is told by `hand`, below; this is for the keyboard, which has a place brought into sight as it comes to it.)
  sea.addEventListener('click', (e) => { const b = e.target.closest('.place'); if (b && !e.detail) choose(b.dataset.place); });
  sea.addEventListener('focusin', (e) => { if (e.target.matches('.place:focus-visible')) centre(...spotOf(e.target.dataset.place), true); });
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
  const calm = () => { clearTimeout(sure); sure = null; anew.textContent = 'Restart'; anew.classList.remove('confirm'); };
  anew.addEventListener('click', () => {
    if (sailing) return;
    if (sure) { calm(); leave(onAnew); return; }
    anew.textContent = 'Tap again';
    anew.classList.add('confirm');
    sure = setTimeout(calm, 3000);
  });
  fleet.addEventListener('click', () => { if (!sailing) leave(onFleet); });
  $('.back').addEventListener('click', () => { if (!sailing) leave(onBack); });

  // The chart is slid, pinched and zoomed by the wheel just as the battle is, and by the same hand.
  const hand = new PlanInput(map, {
    enabled: () => false,
    canLook: () => true,
    pick: () => null,
    tap: (x, y) => {
      const off = (k) => { const [i, j] = spotOf(k); return Math.hypot((i - view.x) * view.scale + page.w / 2 - x, (j - view.y) * view.scale + page.h / 2 - y); };
      const place = [campaign.at, ...next].sort((a, b) => off(a) - off(b))[0];
      if (off(place) < FINGER) choose(place);
      return true;
    },
    onPan: (dx, dy) => {
      view.x -= dx / view.scale;
      view.y -= dy / view.scale;
      put();
      Object.assign(goal, view);
    },
    onZoom: (factor, x, y) => {
      by = [x, y];
      settling = SETTLE;
      zoomTo(view, view.scale * factor, by);
      put();
      Object.assign(goal, view);
    },
    onLookEnd: () => {},
  });

  size();
  lookOn();
  tell();
  asked = requestAnimationFrame(frame);
}
