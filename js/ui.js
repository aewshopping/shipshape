// DOM heads-up display: ship cards (water in the hold, sails), turn/phase,
// buttons, overlays, bars that float over ships and damage pop-ups.

import { paintPlank } from './titleArt.js';
import { TRUMPET, TELESCOPE, SOUND_ON, SOUND_OFF, COG, FULL_SCREEN, RESTART, SHOT_ICONS, WHEEL, WIND, ISLAND, DIE, windArrow } from './icons.js';
import { HULLS } from './config.js';
import { showShips } from './picker.js';
import { showReport } from './report.js';

const $ = (sel) => document.querySelector(sel);

/** The most ships a side's card shows as tabs; a bigger squadron's card shows the ship on show and a list. */
const TABS_SHOWN = 4;

/** What the Grapple button does, while there's no tow line for it to cast off. */
const TARGET_TITLE = 'Choose a ship for her guns to fire on first (M)';
const GRAPPLE_TITLE = 'Grapple: haul any enemy or neutral in reach alongside, or a ship you pick (G)';
const TOW_TITLE = 'Tow: throw a line to one of your ships (W)';

/**
 * A squadron in a few words, by its kinds of ship, the commonest first: "a frigate", "2 frigates, a sloop".
 */
export function squadronWords(designs) {
  const count = new Map();
  for (const d of designs) count.set(d.hull, (count.get(d.hull) ?? 0) + 1);
  const kinds = [...count].sort((a, b) => b[1] - a[1]).map(([hull, n]) => {
    const name = (HULLS[hull]?.name ?? hull).toLowerCase();
    if (n === 1) return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
    return `${n} ${name.startsWith('ship ') ? name.replace('ship', 'ships') : `${name}s`}`;
  });
  return kinds.join(', ');
}

export class UI {
  constructor() {
    this.cardEls = {
      player: $('.card.player'),
      enemy: $('.card.enemy'),
    };
    this.cards = {
      player: $('.card.player .fill.water'),
      enemy: $('.card.enemy .fill.water'),
    };
    this.trends = {
      player: $('.card.player .trend'),
      enemy: $('.card.enemy .trend'),
    };
    this.speedTag = $('#speed-tag');
    this.fireBtn = $('#btn-fire');
    this.grappleBtn = $('#btn-grapple');
    this.towBtn = $('#btn-tow');
    this.boardBtn = $('#btn-board');
    this.surrenderBtn = $('#btn-surrender');
    this.transferBtn = $('#btn-transfer');
    this.targetBtn = $('#btn-target');
    this.ordersBtn = $('#btn-orders');
    this.orderSet = $('#order-set');
    this.ordersBtn.querySelector('.trumpet-ico').innerHTML = TRUMPET;
    this.ordersBtn.addEventListener('click', () => this.toggleOrderSet());
    this.sheet = $('#sheet');
    this.cardShips = {
      player: $('.card.player .card-ship'),
      enemy: $('.card.enemy .card-ship'),
    };
    this.ammoBtns = {
      port: $('#btn-ammo-port'),
      starboard: $('#btn-ammo-starboard'),
    };
    this.meter = $('#turn-indicator');
    this.meterNeedle = this.meter.querySelector('.meter-needle');
    this.meterNumber = this.meter.querySelector('.meter-turn');
    this.meterVerdict = $('.meter-verdict');
    this.windMark = $('.wind-mark'); // the wind's arrow under the enemy's card
    this.meterTurn = 'Turn 1';
    this.meterSays = 'The battle hangs even';
    this.go = $('#btn-go');
    this.goLabel = $('#btn-go .go-label');
    this.goProgress = $('#btn-go .go-progress');
    this.viewBtn = $('#btn-view');
    this.speedBtn = $('#btn-speed');
    this.settingsBtn = $('#btn-settings');
    this.settingsMenu = $('#settings-menu');
    this.soundBtn = $('#btn-sound');
    this.fullBtn = $('#btn-full');
    this.restartBtn = $('#btn-restart');
    this.viewBtn.querySelector('.pix').innerHTML = TELESCOPE;
    this.settingsBtn.querySelector('.pix').innerHTML = COG;
    this.soundBtn.querySelector('.pix').innerHTML = SOUND_ON;
    this.#fitSettings();
    this.restartBtn.querySelector('.pix').innerHTML = RESTART;
    this.overlay = $('#overlay');
    this.titleHTML = this.overlay.innerHTML; // the start screen, to bring back from the menu
    this.youTag = $('.card.player .tag');
    this.labels = $('#labels');
    // The battle's chatter (Holed! Raked! 3 killed, Grappled!, Boat away ...) is still worked out by
    // game.js and handed to `popup`, but NOT CURRENTLY SHOWN: the writing hid the action. Set this
    // true to bring it back; it's meant to become a choice in the battle settings one day.
    this.chatter = false;
    this.shipBars = new Map();
    this.tallies = new Map(); // each ship's tally of the turn, by her id, carried along over her
    this.fleets = { player: $('.card.player .card-fleet'), enemy: $('.card.enemy .card-fleet') };
    this.fleetKeys = { player: '', enemy: '' };
    // A big squadron's card shows only the ship on show and a button that opens the list of them all.
    this.fleetOpen = { player: false, enemy: false };
    document.addEventListener('pointerdown', (e) => {
      for (const team of Object.keys(this.fleetOpen)) {
        if (this.fleetOpen[team] && !this.cardEls[team].contains(e.target)) this.#openFleet(team, false);
      }
    });
    this.cardAuto = { player: $('.card.player .card-auto'), enemy: $('.card.enemy .card-auto') };
    for (const el of Object.values(this.cardAuto)) el.innerHTML = WHEEL;
  }

  /** A duel's card: a ship's wheel by her name while she's left to her captain. */
  setCardAuto(team, on) {
    this.cardAuto[team].classList.toggle('hidden', !on);
  }

  /**
   * A squadron's tabs on her side's card (a fleet action): one per ship, each
   * { name, short, on (the ship on show), out ('✕' sunk, '⚑' struck or taken,
   * or null), water (0 to 1), rising, auto (her own captain has her), group
   * (her fleet, if she's in one) }. The ships of a fleet stand side by side,
   * flagship first, outlined together. Built afresh only when the ships or
   * their state change; the water is kept up to date every call. With no
   * tabs the card shows its single ship, as in a duel.
   */
  setFleet(team, tabs) {
    const card = this.cardEls[team];
    const box = this.fleets[team];
    card.classList.toggle('fleet', tabs.length > 0);
    // More than a card holds: only the ship on show, and the list of them all behind a button.
    const compact = tabs.length > TABS_SHOWN;
    card.classList.toggle('compact', compact);
    if (!compact) this.fleetOpen[team] = false;
    const open = this.fleetOpen[team];
    const key = `${compact ? (open ? 'O' : 'C') : 'T'}:${tabs.map((t) => `${t.name}|${t.on ? 1 : 0}|${t.out ?? ''}|${t.auto ? 1 : 0}|${t.group ?? ''}`).join(',')}`;
    let buttons = [];
    if (key !== this.fleetKeys[team]) {
      this.fleetKeys[team] = key;
      if (compact) buttons = this.#compactFleet(box, tabs, open, team);
      else buttons = this.#tabbedFleet(box, tabs);
    } else {
      buttons = [...box.querySelectorAll('.ship-tab')];
    }
    // Each ship's water, on her tab (or row), and on the ship on show in a compact card.
    const byIndex = new Map(buttons.map((b) => [Number(b.dataset.i), b]));
    for (const b of buttons) {
      const t = tabs[Number(b.dataset.i)];
      const fill = b.querySelector('.fill');
      if (!t || !fill) continue;
      const w = `${(Math.max(0, Math.min(1, t.water)) * 100).toFixed(1)}%`;
      if (fill.style.width !== w) fill.style.width = w;
      fill.classList.toggle('rising', !!t.rising);
      fill.classList.toggle('critical', t.water > 0.6);
    }
    return byIndex;
  }

  /** A tab for each ship, a fleet's side by side within one outline. */
  #tabbedFleet(box, tabs) {
    const items = [];
    const buttons = [];
    let group = null;
    tabs.forEach((t, i) => {
      const b = this.#shipTab(t, i, t.on ? `${t.short}${t.out ? ` ${t.out}` : ''}` : (t.out ?? t.short[0]));
      if (t.group == null) {
        group = null;
        items.push(b);
      } else {
        if (!group || group.dataset.group !== String(t.group)) {
          group = document.createElement('span');
          group.className = 'tab-group';
          group.dataset.group = String(t.group);
          group.setAttribute('role', 'group');
          group.setAttribute('aria-label', 'A fleet');
          items.push(group);
        }
        group.appendChild(b);
      }
      buttons.push(b);
    });
    box.replaceChildren(...items);
    return buttons;
  }

  /**
   * A big squadron: the ship on show as one wide tab, a button giving how many ships the side has that opens
   * (`open`) a list of them all, a row a ship, each fleet's rows marked together.
   */
  #compactFleet(box, tabs, open, team) {
    const buttons = [];
    const i = Math.max(0, tabs.findIndex((t) => t.on));
    const t = tabs[i];
    const shown = this.#shipTab(t, i, `${t.short}${t.out ? ` ${t.out}` : ''}`);
    buttons.push(shown);
    const more = document.createElement('button');
    more.type = 'button';
    more.className = `fleet-more${open ? ' open' : ''}`;
    more.textContent = `${tabs.length} ▾`;
    more.title = `All ${tabs.length} ships`;
    more.setAttribute('aria-label', more.title);
    more.setAttribute('aria-expanded', String(open));
    more.addEventListener('click', () => this.#openFleet(team, !this.fleetOpen[team]));
    const items = [shown, more];
    if (open) {
      const list = document.createElement('div');
      list.className = 'fleet-list';
      list.setAttribute('role', 'list');
      tabs.forEach((x, k) => {
        const row = this.#shipTab(x, k, `${x.name}${x.out ? ` ${x.out}` : ''}`);
        row.classList.add('row');
        if (x.group != null) row.dataset.group = String(x.group % 4);
        buttons.push(row);
        list.appendChild(row);
      });
      items.push(list);
    }
    box.replaceChildren(...items);
    return buttons;
  }

  /** One ship's tab: `word` its label, her wheel if she's left to her captain, her water beneath. */
  #shipTab(t, i, word) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ship-tab${t.on ? ' on' : ''}${t.out ? ' out' : ''}${t.auto ? ' auto' : ''}`;
    b.dataset.i = i;
    const w = document.createElement('span');
    w.className = 'tab-word';
    w.textContent = word;
    b.appendChild(w);
    if (t.auto) {
      const a = document.createElement('span');
      a.className = 'tab-auto';
      a.setAttribute('aria-hidden', 'true');
      a.innerHTML = WHEEL;
      b.appendChild(a);
    }
    const auto = t.auto ? ' (left to her captain)' : '';
    b.title = t.on ? `${t.name}${auto}: show her condition` : `${t.name}${auto}: put her on show`;
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', t.on ? 'true' : 'false');
    const bar = document.createElement('span');
    bar.className = 'tab-bar';
    bar.innerHTML = '<span class="fill"></span>';
    b.appendChild(bar);
    return b;
  }

  /** Open or close a big squadron's list of ships (it's drawn afresh at the next frame). */
  #openFleet(team, open) {
    if (this.fleetOpen[team] === open) return;
    this.fleetOpen[team] = open;
    this.fleetKeys[team] = '';
  }

  /** A squadron tab tapped: `cb(team, index)`. */
  onShipTab(cb) {
    for (const team of Object.keys(this.fleets)) {
      this.fleets[team].addEventListener('click', (e) => {
        const b = e.target.closest('.ship-tab');
        if (!b) return;
        // A row of the list chooses her and closes it.
        if (b.classList.contains('row')) this.#openFleet(team, false);
        cb(team, Number(b.dataset.i));
      });
    }
  }

  /** One player or two. With two, neither card says "You": the captain giving orders has his card outlined. */
  setMode(mode) {
    const two = mode === 'two';
    this.youTag.classList.toggle('hidden', two);
    document.body.classList.toggle('two', two);
  }

  /**
   * Colour the screen by what's happening in a two-player game: `team` while
   * that captain gives his orders, 'watch' as the turn plays out, 'review' while
   * both look over the damage, null for none.
   */
  setStage(stage) {
    if (stage) document.body.dataset.stage = stage;
    else delete document.body.dataset.stage;
  }

  /** Show `name` on a side's card: in a squadron, the ship of that side on show. */
  setCardName(team, name) {
    const el = this.cardShips[team];
    if (el.textContent === name) return;
    el.textContent = name;
    this.cardEls[team].querySelector('.card-head').setAttribute('aria-label', `${name}: show ship's condition`);
  }

  /** Mark the card of the ship whose orders are being given (null: neither). */
  setActiveCard(team) {
    for (const [t, el] of Object.entries(this.cardEls)) el.classList.toggle('active', t === team);
  }

  /** The start screen, over its picture (`titleArt.js`): `onStart()` when Start is tapped. */
  showTitle(onStart) {
    this.overlay.innerHTML = this.titleHTML;
    this.overlay.classList.remove('hidden', 'curtain');
    this.overlay.classList.add('start');
    document.body.classList.add('title');
    const start = this.overlay.querySelector('#btn-start');
    paintPlank(start.firstElementChild, 'START', 84);
    start.addEventListener('click', onStart, { once: true });
  }

  /**
   * Two players: an opaque screen between captains, so neither sees the
   * other's orders (or, `deploy`, where the other placed his ships). `onReady`
   * when the captain whose turn it is takes the helm.
   */
  showHandover({ team, admiral, ship, fleet = 1, other, turn, intro, deploy = false }, onReady) {
    this.overlay.innerHTML = `
      <div class="panel handover ${team}">
        <p class="subtitle">${deploy ? 'Deployment' : `Turn ${turn}`}</p>
        <h2 class="team-${team}"></h2>
        <p class="subtitle"><span class="ship-line"></span><br><b class="look-away"></b></p>
        ${intro ? '<p class="subtitle small">You each plot your move and give your orders in secret. Then both ships sail at once and you watch together.</p>' : ''}
        <button class="btn" type="button">Take the Helm</button>
      </div>`;
    // Names are the players' own: set them as text, never as markup.
    this.overlay.querySelector('h2').textContent = admiral;
    this.overlay.querySelector('.ship-line').textContent = deploy
      ? (fleet > 1 ? 'Place your ships in your zone, unseen.' : `Place the ${ship} in your zone, unseen.`)
      : fleet > 1 ? `Your ${fleet} ships await your orders.` : `The ${ship} awaits your orders.`;
    this.overlay.querySelector('.look-away').textContent = `${other}: look away!`;
    this.overlay.classList.remove('hidden', 'start');
    this.overlay.classList.add('curtain');
    document.body.classList.add('curtain');
    this.overlay.querySelector('button').addEventListener('click', onReady, { once: true });
  }

  /**
   * The shipyard, from the battle settings: a design for each of `fleet` ships a side (`ships`, changed in place;
   * `names`, each side's ships), and `wind` whether the battle has one. `onDone(ships)` goes back.
   */
  showShips({ ships, names, most, wind }, onDone) {
    showShips(this.overlay, { ships, names, most, wind }, onDone);
  }

  /**
   * Battle settings, before the battle: one player or two (`mode`), the admirals' names, British and French
   * (the French one the computer's in a one-player game; each commands his side's
   * first ship, and her captain goes by his name), the ships each side brings, and any neutrals (and a
   * way to the shipyard to choose them), and the weather: by day or by night,
   * whether a wind blows, and what lies about the battle (`terrain`: shoals, an island, a sea of islands, or deep sea,
   * the button turning through them), and which: its chart
   * code (`chart`: `code`, and `kept` once the player types one; the die rolls another
   * with `roll()`, up to `codeMax`).
   * `onStart({ mode, names, weather, wind, terrain, chart })` sets sail; `onBack()` returns to
   * the start screen; `onShips` (with the same) opens the shipyard.
   */
  showSettings({ mode, names, weather = 'day', wind = false, terrain = 'shoals', chart = { code: null, kept: false }, codeMax = 99999, roll = () => 1, ships: shipsChosen = null, nameMax }, onStart, onBack, onShips) {
    const admiral = (team, side) => `
        <label class="admiral ${team}">
          <span class="pennant" aria-hidden="true"></span>
          <span class="admiral-ship">${side}</span>
          <input type="text" maxlength="${nameMax}" autocomplete="off" spellcheck="false" aria-label="The ${side} admiral">
        </label>`;
    this.overlay.innerHTML = `
      <div class="panel settings">
        <h2>Muster for Battle</h2>
        <div class="mode-row" role="radiogroup" aria-label="One player or two">
          <button id="btn-play1" class="fleet-btn mode-btn" type="button" role="radio" data-mode="one">One Player</button>
          <button id="btn-play2" class="fleet-btn mode-btn" type="button" role="radio" data-mode="two">Two Players</button>
        </div>
        <section class="set-block">
          <h3>Admirals</h3>
          ${admiral('player', 'British')}
          ${admiral('enemy', 'French')}
        </section>
        <section class="set-block">
          <h3>Ships</h3>
          <button class="ships-btn" type="button"><span class="ships-what"><span class="ships-side player"></span><span class="ships-side enemy"></span><span class="ships-side neutral"></span></span><span class="ships-go">Choose ›</span></button>
        </section>
        <section class="set-block">
          <h3>Weather and terrain</h3>
          <div class="soon-row">
            <div class="light-set" role="radiogroup" aria-label="Day or night">
            <button class="fleet-btn light-btn" type="button" role="radio" data-light="day"><span class="light-icon day" aria-hidden="true"></span>Day</button>
            <button class="fleet-btn light-btn" type="button" role="radio" data-light="night"><span class="light-icon night" aria-hidden="true"></span>Night</button>
            </div>
            <button class="fleet-btn wind-btn" type="button" aria-pressed="false" title="Wind: ships under sail are slowed heading into it"><span class="wind-icon" aria-hidden="true">${WIND}</span>Wind</button>
            <button class="fleet-btn wind-btn land-btn" type="button" aria-pressed="false"><span class="wind-icon" aria-hidden="true">${ISLAND}</span><span class="land-word">Island</span></button>
          </div>
          <div class="chart-row">
            <label class="chart-code"><span class="chart-word">Island chart</span><input type="text" inputmode="numeric" maxlength="${String(codeMax).length}" autocomplete="off" spellcheck="false" placeholder="new" title="The same chart, the same land and field: fight a battle again, or give a friend the code"></label>
            <button class="fleet-btn die-btn" type="button" title="A new chart: other land" aria-label="A new chart">${DIE}</button>
          </div>
        </section>
        <div class="btn-row">
          <button class="btn alt back" type="button">Back</button>
          <button class="btn sail" type="button">To Battle!</button>
        </div>
      </div>`;
    this.overlay.classList.remove('hidden', 'curtain', 'start');
    this.overlay.scrollTop = 0;
    const root = this.overlay;
    // One player or two. The French admiral is the second player, or the computer in a one-player game: each keeps
    // his own name, so what's typed for one is put by when the other takes his place.
    const called = { ...names };
    let playing = mode;
    const french = () => (playing === 'two' ? 'enemy' : 'computer');
    const british = root.querySelector('.admiral.player input');
    const foe = root.querySelector('.admiral.enemy input');
    const modeBtns = [...root.querySelectorAll('.mode-btn')];
    const showMode = () => {
      for (const b of modeBtns) {
        const on = b.dataset.mode === playing;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
      }
      root.querySelector('.admiral.enemy .admiral-ship').textContent = playing === 'two' ? 'French' : 'French (the computer)';
      foe.value = called[french()];
    };
    for (const b of modeBtns) b.addEventListener('click', () => { called[french()] = foe.value; playing = b.dataset.mode; showMode(); });
    british.value = called.player;
    showMode();
    // What each side brings, on the button to the shipyard: how many ships, and of what kinds.
    if (shipsChosen) {
      for (const [team, called] of [['player', 'British'], ['enemy', 'French'], ['neutral', 'Neutral']]) {
        const name = document.createElement('b');
        const n = shipsChosen[team].length;
        name.textContent = `${called}${n > 1 ? ` (${n})` : ''}`;
        root.querySelector(`.ships-side.${team}`).replaceChildren(name, `: ${squadronWords(shipsChosen[team]) || 'none'}`);
      }
    }
    // The weather: by day or by night, one lit up.
    let light = weather;
    const lightBtns = [...root.querySelectorAll('.light-btn')];
    const pickLight = () => {
      for (const b of lightBtns) {
        const on = b.dataset.light === light;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
      }
    };
    for (const b of lightBtns) b.addEventListener('click', () => { light = b.dataset.light; pickLight(); });
    pickLight();
    // The wind: on or off.
    let blowing = wind;
    const windBtn = root.querySelector('.wind-btn:not(.land-btn)');
    const showWind = () => {
      windBtn.classList.toggle('on', blowing);
      windBtn.setAttribute('aria-pressed', String(blowing));
    };
    windBtn.addEventListener('click', () => { blowing = !blowing; showWind(); });
    showWind();
    // The terrain: open sea with shoals, an island off the battle, a sea of islands about it (each with the chart's
    // shoals), or deep sea with nothing at all; each tap turns to the next.
    const LANDS = ['shoals', 'island', 'islands', 'deep'];
    const SAYS = {
      shoals: ['Shoals', 'Shoals: open sea full of sandbanks to find a way between. Tap for an island off the battle'],
      island: ['Island', 'Island: a tropic island lies off the battle, its shore and rocks solid to ships and shot, with shoals. Tap for a sea of islands'],
      islands: ['Islands', 'Islands: a sea of small islands about the battle, solid to ships and shot, with shoals. Tap for deep sea'],
      deep: ['Deep sea', 'Deep sea: nothing but water. Tap for shoals'],
    };
    let land = LANDS.includes(terrain) ? terrain : 'shoals';
    const landBtn = root.querySelector('.land-btn');
    const chartRow = root.querySelector('.chart-row');
    const showLand = () => {
      const [word, title] = SAYS[land];
      landBtn.classList.toggle('on', land !== 'deep');
      landBtn.setAttribute('aria-pressed', String(land !== 'deep'));
      landBtn.querySelector('.land-word').textContent = word;
      landBtn.title = title;
      chartRow.querySelector('.chart-word').textContent = `${word} chart`;
      chartRow.hidden = land === 'deep';
    };
    landBtn.addEventListener('click', () => { land = LANDS[(LANDS.indexOf(land) + 1) % LANDS.length]; showLand(); });
    showLand();
    // The island's chart: the code shown is the next battle's, a new one each battle unless the player types one.
    let charted = { ...chart };
    const codeIn = chartRow.querySelector('input');
    codeIn.value = charted.code ? String(charted.code) : '';
    codeIn.addEventListener('input', () => {
      const digits = codeIn.value.replace(/\D/g, '').slice(0, String(codeMax).length);
      if (digits !== codeIn.value) codeIn.value = digits;
      const n = Number(digits);
      charted = n >= 1 && n <= codeMax ? { code: n, kept: true } : { code: null, kept: false };
    });
    chartRow.querySelector('.die-btn').addEventListener('click', () => {
      charted = { code: roll(), kept: false };
      codeIn.value = String(charted.code);
    });
    const chosen = () => ({ mode: playing, names: { ...called, player: british.value, [french()]: foe.value }, weather: light, wind: blowing, terrain: land, chart: charted });
    root.querySelector('.sail').addEventListener('click', () => onStart(chosen()), { once: true });
    const yard = root.querySelector('.ships-btn');
    if (onShips) yard.addEventListener('click', () => onShips(chosen()), { once: true });
    else yard.remove();
    root.querySelector('.back').addEventListener('click', onBack, { once: true });
    for (const el of [british, foe, codeIn]) {
      el.addEventListener('keydown', (e) => {
        e.stopPropagation(); // typing a name mustn't work the guns
        if (e.key === 'Enter') el.blur();
      });
    }
  }

  hideHandover() {
    this.overlay.classList.add('hidden');
    this.overlay.classList.remove('curtain');
    document.body.classList.remove('curtain');
  }

  onGo(cb) { this.go.addEventListener('click', cb); }

  /** Abandoning the battle takes two taps: the first arms it for a few seconds. */
  onRestart(cb) {
    const btn = this.restartBtn;
    let timer = null;
    const disarm = () => {
      clearTimeout(timer);
      btn.classList.remove('confirm');
    };
    btn.addEventListener('click', () => {
      if (btn.classList.contains('confirm')) {
        disarm();
        cb();
      } else {
        btn.classList.add('confirm');
        timer = setTimeout(disarm, 3000);
      }
    });
  }
  onFire(cb) {
    this.fireBtn.addEventListener('click', cb);
  }
  onGrapple(cb) {
    this.grappleBtn.addEventListener('click', cb);
  }
  onTow(cb) {
    this.towBtn.addEventListener('click', cb);
  }
  onBoard(cb) {
    this.boardBtn.addEventListener('click', cb);
  }
  onTransfer(cb) {
    this.transferBtn.addEventListener('click', cb);
  }
  onTarget(cb) {
    this.targetBtn.addEventListener('click', cb);
  }

  /** Show or hide the crew orders (the speaking trumpet): `open` true or false, or flip them. */
  toggleOrderSet(open = this.orderSet.classList.contains('hidden')) {
    this.orderSet.classList.toggle('hidden', !open);
    this.ordersBtn.classList.toggle('open', open);
    this.ordersBtn.setAttribute('aria-expanded', String(open));
  }

  /** The strike button opens the ways to give her up (a sheet: strike, scuttle or burn her). */
  onSurrender(cb) {
    this.surrenderBtn.addEventListener('click', cb);
  }

  onAmmo(cb) {
    for (const side of Object.keys(this.ammoBtns)) this.ammoBtns[side].addEventListener('click', () => cb(side));
  }
  /**
   * The Fire button: whether she fires as she bears (one order for both
   * batteries), and under it each battery's count (port on the left,
   * starboard on the right) and what the count means. With her robot
   * captain at the wheel (`robot`), it says so and gives no orders.
   */
  setFire({ armed, enabled, robot = false }) {
    const el = this.fireBtn;
    el.disabled = !enabled;
    el.classList.toggle('armed', armed && !robot);
    el.classList.toggle('robot', robot);
    const title = el.querySelector('.fire-title');
    const text = robot ? 'Captain has the wheel' : armed ? 'Fire as she bears' : 'Hold fire';
    if (title.textContent !== text) title.textContent = text;
  }

  /**
   * A side's shot button (on a ship whose guns are all in her bow, `bow`, either
   * is theirs): a picture of the shot inside a ring that sweeps round in the side's colour as her next gun loads (`reload`, 0-1), and a
   * badge (`count`): guns ready to fire, or while none are, the seconds until
   * the next. It glows when a gun on that side is ready, and gets a gold
   * border when guns must be drawn and reloaded with the new shot.
   */
  setAmmo(side, { name, kind, warn, enabled, reload = 1, count = '', ready = false, robot = false, bow = false, only = false }) {
    const el = this.ammoBtns[side];
    el.disabled = !enabled;
    el.classList.toggle('robot', robot); // her own captain has her guns: no port red or starboard green
    el.classList.toggle('bow', bow);     // her guns are all in her bow: both buttons are theirs, in their own colour
    const label = only ? `${name}: it throws nothing else` : `${bow ? 'Bow guns' : side === 'port' ? 'Port' : 'Starboard'}: ${name}. Tap to change.`;
    if (el.dataset.kind !== kind) {
      el.dataset.kind = kind;
      el.querySelector('.ammo-ico').innerHTML = SHOT_ICONS[kind] ?? SHOT_ICONS.round;
    }
    if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
    el.classList.toggle('warn', warn);
    el.classList.toggle('ready', ready);
    el.style.setProperty('--reload', Math.max(0, Math.min(1, reload)).toFixed(3));
    const badge = el.querySelector('.ammo-count');
    if (badge.textContent !== count) badge.textContent = count;
    badge.classList.toggle('wait', !ready);
  }

  /**
   * The crew orders: grapple (`hooked`: the one ship her irons are for, if any), tow (only with a consort, `towable`; choosing one, ordered or on a line, `tow`; `towing` and `towedBy`: the names of the ships at the other ends), board or defend (only while she's in a grapple,
   * `grappled`), strike (`ending`: which way she's to be given up this turn, `surrender`, `scuttle` or `burn`, if any), and transfer (`transfers`: parties ordered across this
   * turn; `picking`: choosing the ship to send them to), and target (only where there's a choice of enemies, `markable`; `marked`:
   * the name of the one to be fired on first, if any; `marking`: choosing her). A gold dot on the
   * trumpet tells of any order given while they're hidden.
   */
  setBoarding({ grapple, hooked = null, towable = false, tow = false, towing = null, towedBy = null, board, ending = null, enabled, sends = enabled, grappled = true, transfers = 0, picking = false, markable = false, marking = false, marked = null }) {
    this.grappleBtn.disabled = !enabled;
    this.boardBtn.disabled = !enabled;
    this.surrenderBtn.disabled = !enabled;
    this.transferBtn.disabled = !sends;
    this.boardBtn.classList.toggle('hidden', !grappled);
    this.targetBtn.disabled = !enabled;
    this.targetBtn.classList.toggle('hidden', !markable);
    this.targetBtn.classList.toggle('on', marking || !!marked);
    this.targetBtn.setAttribute('aria-pressed', String(marking || !!marked));
    const mark = marked ? `Firing on ${marked} first: tap to fire at will (M)` : TARGET_TITLE;
    if (this.targetBtn.title !== mark) this.targetBtn.title = mark;
    const on = picking || transfers > 0;
    this.transferBtn.classList.toggle('on', on);
    this.transferBtn.setAttribute('aria-pressed', String(on));
    const tw = this.transferBtn.querySelector('.order-word');
    const tt = picking ? 'Tap ship' : transfers ? `${transfers} to go` : 'Transfer';
    if (tw.textContent !== tt) tw.textContent = tt;
    this.ordersBtn.querySelector('.order-dot').classList.toggle('hidden', !(grapple || tow || (grappled && board) || ending || transfers || picking || (markable && (marking || marked))));
    this.surrenderBtn.classList.toggle('on', !!ending);
    this.surrenderBtn.setAttribute('aria-pressed', String(!!ending));
    const sw = this.surrenderBtn.querySelector('.order-word');
    const st = { surrender: 'Striking', scuttle: 'Scuttle', burn: 'Burn' }[ending] ?? 'Strike';
    if (sw.textContent !== st) sw.textContent = st;
    this.grappleBtn.classList.toggle('on', grapple);
    this.grappleBtn.setAttribute('aria-pressed', String(grapple));
    const gt = grapple ? `Grappling ${hooked ?? 'any enemy or neutral in reach'}: tap to cast off (G)` : GRAPPLE_TITLE;
    if (this.grappleBtn.title !== gt) this.grappleBtn.title = gt;
    this.towBtn.disabled = !enabled;
    this.towBtn.classList.toggle('hidden', !towable && !tow);
    this.towBtn.classList.toggle('on', tow);
    this.towBtn.setAttribute('aria-pressed', String(tow));
    const ww = this.towBtn.querySelector('.order-word');
    const wd = towing ? 'Release' : tow ? 'Tap ship' : 'Tow'; // a ship she's towing is hers alone to let go
    if (ww.textContent !== wd) ww.textContent = wd;
    const wt = towing ? `Towing the ${towing}: tap to release her (W)` : towedBy ? `${TOW_TITLE}. The ${towedBy} has her in tow` : TOW_TITLE;
    if (this.towBtn.title !== wt) this.towBtn.title = wt;
    this.boardBtn.classList.toggle('on', board);
    this.boardBtn.setAttribute('aria-pressed', String(board));
    const word = this.boardBtn.querySelector('.order-word');
    const text = board ? 'Board' : 'Defend';
    if (word.textContent !== text) word.textContent = text;
  }

  onView(cb) { this.viewBtn.addEventListener('click', cb); }
  onSpeed(cb) { this.speedBtn.addEventListener('click', cb); }
  onSound(cb) { this.soundBtn.addEventListener('click', cb); }

  setSound(on) {
    this.soundBtn.querySelector('.pix').innerHTML = on ? SOUND_ON : SOUND_OFF;
    this.#setSetting(this.soundBtn, on);
  }

  /** The settings menu: its button, the full screen setting (sound is the game's to turn on and off), and closing it. */
  #fitSettings() {
    this.settingsBtn.addEventListener('click', () => this.toggleSettings());
    // A choice made, or a tap anywhere else, puts it away.
    this.settingsMenu.addEventListener('click', (e) => { if (e.target.closest('.set-row')) this.toggleSettings(false); });
    document.addEventListener('pointerdown', (e) => {
      if (this.settingsOpen && !e.target.closest('#settings')) this.toggleSettings(false);
    });
    this.fullBtn.querySelector('.pix').innerHTML = FULL_SCREEN;
    this.fullBtn.hidden = !document.fullscreenEnabled; // an iPhone's browser has none to offer
    this.fullBtn.addEventListener('click', () => this.setFullScreen(!document.fullscreenElement));
    // The phone's own gestures (or Escape) leave full screen too, so go by what the browser says.
    document.addEventListener('fullscreenchange', () => this.#setSetting(this.fullBtn, !!document.fullscreenElement));
  }

  /** Take the whole screen, or give it back. The browser allows it only at a tap (or a key). */
  setFullScreen(on) {
    if (!document.fullscreenEnabled || on === !!document.fullscreenElement) return;
    const done = on ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }) : document.exitFullscreen();
    done.catch(() => { /* refused: the screen stays as it was, and the setting says so */ });
  }

  /** Show whether a setting is on. */
  #setSetting(btn, on) {
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('.set-state').textContent = on ? 'On' : 'Off';
  }

  get settingsOpen() {
    return !this.settingsMenu.classList.contains('hidden');
  }

  /** Open the settings over their button, or put them away. */
  toggleSettings(open = !this.settingsOpen) {
    this.settingsMenu.classList.toggle('hidden', !open);
    this.settingsBtn.classList.toggle('open', open);
    this.settingsBtn.setAttribute('aria-expanded', String(open));
  }

  /** The telescope: lit while the glass follows a ship (`name`), or offering to. */
  setFollow(name) {
    const on = !!name;
    this.viewBtn.classList.toggle('on', on);
    this.viewBtn.setAttribute('aria-pressed', String(on));
    const text = on ? `Telescope: following the ${name}; tap to look about freely` : 'Telescope: close in on a ship and follow her';
    this.viewBtn.setAttribute('aria-label', text);
    this.viewBtn.title = `${text} (V)`;
  }

  /** The watch speed on its button: ½×, 1× or 2×; or, `runOn`, >>, for turns that follow one another without a stop. */
  setSpeed(speed, runOn = false) {
    const pace = `${speed === 0.5 ? '½' : speed}×`;
    const text = runOn ? '>>' : pace;
    const word = this.speedBtn.querySelector('.speed-word');
    if (word.textContent !== text) word.textContent = text;
    this.speedBtn.setAttribute('aria-label', runOn ? `Run on, at ${pace}: tap to change` : `Watch speed ${text}: tap to change`);
  }

  /** Tap a ship's card to see her condition. */
  onCard(cb) {
    for (const team of Object.keys(this.cardEls)) {
      this.cardEls[team].querySelector('.card-head').addEventListener('click', () => cb(team));
    }
  }

  /**
   * Water in the hold: frac 0 (dry) to 1 (founders). `net` is how fast it's
   * gaining on the pumps: + while it rises (++ at `fast` or more, and the bar
   * pulses), − while the pumps are winning.
   */
  setWater(team, frac, net = 0, fast = Infinity) {
    const el = this.cards[team];
    const w = `${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%`;
    if (el.style.width !== w) el.style.width = w;
    const rising = net > 0.05;
    el.classList.toggle('rising', rising);
    el.classList.toggle('critical', frac > 0.6);
    const sign = net >= fast ? '++' : rising ? '+' : net < -0.05 && frac > 0.005 ? '−' : '';
    const t = this.trends[team];
    if (t.textContent !== sign) {
      t.textContent = sign;
      t.className = `trend${sign === '++' ? ' fast' : sign === '+' ? ' up' : sign ? ' down' : ''}`;
    }
  }

  /** Speed read-out beside the ghost ship. */
  showSpeedTag(x, y, fromKnots, toKnots, canSail = true) {
    const el = this.speedTag;
    let cls = '';
    let arrow = '';
    if (toKnots <= 0) {
      cls = 'stopped';
    } else if (toKnots > fromKnots) {
      cls = 'up';
      arrow = '▲ ';
    } else if (toKnots < fromKnots) {
      cls = 'down';
      arrow = '▼ ';
    }
    const stop = canSail ? 'Heave to: stopped' : 'Dead in the water';
    const text = toKnots <= 0 ? stop : `${arrow}${toKnots} knots`;
    if (el.dataset.text !== text) {
      el.dataset.text = text;
      el.innerHTML = '';
      const span = document.createElement('span');
      span.className = cls;
      span.textContent = text;
      el.appendChild(span);
    }
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.classList.remove('hidden');
  }

  hideSpeedTag() {
    this.speedTag.classList.add('hidden');
  }

  /**
   * The turn: its number alone over the gauge's pivot (none while the ships
   * deploy), and in words in the gauge's spoken label.
   */
  setTurn(n) {
    this.meterTurn = typeof n === 'number' ? `Turn ${n}` : n;
    const shown = typeof n === 'number' ? String(n) : '';
    if (this.meterNumber.textContent !== shown) this.meterNumber.textContent = shown;
    this.#sayMeter();
  }

  /**
   * The weather gauge: `share` is the player's side's part of the battle's
   * strength, 0 to 1. The needle leans to port (blue) for him, to starboard
   * (red) for the enemy, upright for an even fight. `label` says it in words,
   * for a screen reader and a hover only.
   */
  setMeter(share, label) {
    const turn = `rotate(${((0.5 - share) * 180).toFixed(1)}deg)`;
    if (this.meterNeedle.style.transform !== turn) this.meterNeedle.style.transform = turn;
    if (label === this.meterSays) return;
    this.meterSays = label;
    this.#sayMeter();
  }

  /**
   * The battle's verdict, written under the gauge once it's decided ('Victory!',
   * 'Defeat', a winner's name): `kind` is win, loss or draw, for its colour.
   * Null clears it for the next battle.
   */
  setVerdict(text, kind = 'win') {
    this.meterVerdict.textContent = text ?? '';
    this.meterVerdict.dataset.kind = kind;
    this.#sayMeter();
  }

  /**
   * The wind's arrow under the enemy's card: `from` is where the wind blows from (radians on the screen), and the
   * arrow flies the other way. Null, with no wind, hides it.
   */
  setWind(from) {
    this.windMark.hidden = from == null;
    if (from == null) return;
    this.windMark.innerHTML = windArrow(from + Math.PI);
    const quarter = ['the right', 'the lower right', 'below', 'the lower left', 'the left', 'the upper left', 'above', 'the upper right'];
    this.windMark.setAttribute('aria-label', `The wind blows from ${quarter[((Math.round(from / (Math.PI / 4)) % 8) + 8) % 8]}`);
  }

  /** The gauge's label: the verdict if the battle's decided, the turn, then how the battle stands. */
  #sayMeter() {
    const verdict = this.meterVerdict?.textContent;
    const said = `${verdict ? `${verdict}${/[.!]$/.test(verdict) ? '' : '.'} ` : ''}${this.meterTurn}. ${this.meterSays}`; // a name keeps its capital
    this.meter.setAttribute('aria-label', said);
    this.meter.title = said;
  }

  /** The big button: Set Sail when planning; while a turn plays out, `sailing`, it shows how far through the turn they are. */
  setGo({ enabled, label, progress = 0, sailing = false }) {
    this.go.disabled = !enabled;
    this.go.classList.toggle('sailing', sailing);
    if (label && this.goLabel.textContent !== label) {
      this.goLabel.textContent = label;
      this.go.classList.toggle('wordy', label.length > 12); // two lines, in smaller letters
    }
    this.goProgress.style.width = `${progress * 100}%`;
  }


  hideOverlay() { this.overlay.classList.add('hidden'); }

  /** The end of a battle: its report (`report.js`). Sail Again replays the same mode; Menu goes back to the start screen. */
  showResult(report, onAgain, onMenu) { showReport(this.overlay, report, onAgain, onMenu); }

  /**
   * The sheet at the foot of the screen, in place of the buttons, for sending
   * hands between two ships (or settling a prize). `ships`: the two, each
   * { name, team, zoom() } (the chip opens and closes her condition panel;
   * with no `zoom`, as for a boat, it opens nothing);
   * `counts(n)`: the hands each would have with `n` sent (for an enemy,
   * [ours, hers] aboard her); `n`, `min`, `max`
   * and `step` (whether `n` can be changed) for the stepper; `note(n)`: a line
   * under it (in gold if `warn`); `buttons`: each { label (text, or
   * `(n) => text`), cls, act(n), disabled, and `confirm(n)`, the warning it
   * shows for a second tap before it acts }. With no ships it's only a question
   * and its buttons.
   */
  showSheet({ question, ships = null, counts = null, n = 0, min = 0, max = 0, step = true, note = () => '', warn = false, buttons = [], stack = false }) {
    const el = this.sheet;
    el.innerHTML = `
      <p class="sheet-q"></p>
      ${ships ? `<div class="sheet-crew">
        <button class="ship-chip a" type="button"><span class="chip-name"></span><span class="chip-n"><b></b><i aria-hidden="true">🔍</i></span></button>
        <div class="sheet-step">
          <button class="step less" type="button" aria-label="Fewer hands">−</button>
          <b class="sheet-n" aria-live="polite"></b>
          <button class="step more" type="button" aria-label="More hands">+</button>
        </div>
        <button class="ship-chip b" type="button"><span class="chip-name"></span><span class="chip-n"><b></b><i aria-hidden="true">🔍</i></span></button>
      </div>` : ''}
      <p class="sheet-note"></p>
      <div class="sheet-btns${stack ? ' stack' : ''}"></div>`;
    el.querySelector('.sheet-q').textContent = question;
    const btns = buttons.map((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sbtn ${b.cls ?? ''}`;
      btn.disabled = !!b.disabled;
      // A button with `confirm` asks again (its label turned to the warning) before it acts.
      btn.addEventListener('click', () => {
        if (b.confirm && !btn.classList.contains('armed')) {
          btn.classList.add('armed');
          btn.textContent = b.confirm(n);
          return;
        }
        b.act(n);
      });
      el.querySelector('.sheet-btns').appendChild(btn);
      return [btn, b];
    });
    const show = () => {
      if (ships) {
        const [na, nb] = counts(n);
        ships.forEach((ship, i) => {
          const chip = el.querySelector(i ? '.ship-chip.b' : '.ship-chip.a');
          chip.querySelector('.chip-name').textContent = ship.name; // the players' own names: text, never markup
          const k = i ? nb : na;
          // A number is her hands; an enemy's is [ours, hers], a fight; words are just that.
          chip.querySelector('b').textContent = typeof k === 'string' ? k : Array.isArray(k) ? `⚔ ${k[0]} v ${k[1]}` : `👤 ${k}`;
          chip.dataset.team = ship.team;
          const said = typeof k === 'string' ? k : Array.isArray(k) ? `${k[0]} of ours against her ${k[1]}` : `${k} hands`;
          chip.setAttribute('aria-label', `${ship.name}: ${said}${ship.zoom ? '. Show her condition' : ''}`);
          chip.disabled = !ship.zoom;
          chip.querySelector('i').hidden = !ship.zoom;
        });
        el.querySelector('.sheet-n').textContent = step ? `${n} ⇨` : '⇨';
        el.querySelector('.sheet-step').classList.toggle('fixed', !step);
        el.querySelector('.less').disabled = !step || n <= min;
        el.querySelector('.more').disabled = !step || n >= max;
      }
      const said = el.querySelector('.sheet-note');
      said.textContent = note(n);
      said.classList.toggle('warn', warn);
      for (const [btn, b] of btns) {
        btn.classList.remove('armed'); // the number changed: ask again
        btn.textContent = typeof b.label === 'function' ? b.label(n) : b.label;
      }
    };
    if (ships) {
      el.querySelector('.less').addEventListener('click', () => { n = Math.max(min, n - 1); show(); });
      el.querySelector('.more').addEventListener('click', () => { n = Math.min(max, n + 1); show(); });
      ships.forEach((ship, i) => el.querySelector(i ? '.ship-chip.b' : '.ship-chip.a').addEventListener('click', () => ship.zoom?.()));
    }
    show();
    el.classList.remove('hidden');
    document.body.classList.add('sheet-open');
  }

  /** Light up the chip of the ship whose condition panel is open (0 or 1; null for neither). */
  setSheetZoom(i) {
    this.sheet.querySelectorAll('.ship-chip').forEach((chip, k) => {
      chip.classList.toggle('on', k === i);
      chip.setAttribute('aria-pressed', String(k === i));
    });
  }

  get sheetOpen() {
    return !this.sheet.classList.contains('hidden');
  }

  hideSheet() {
    this.sheet.classList.add('hidden');
    this.sheet.replaceChildren();
    document.body.classList.remove('sheet-open');
  }

  /** The water in her hold, in a small bar floating above a ship. */
  shipBar(ship) {
    let el = this.shipBars.get(ship.id);
    if (!el) {
      el = document.createElement('div');
      el.innerHTML = '<div class="track"><div class="fill water"></div></div>';
      this.labels.appendChild(el);
      this.shipBars.set(ship.id, el);
    }
    return el;
  }

  placeShipBar(ship, x, y, visible) {
    const el = this.shipBar(ship);
    // In her side's colour: her captor's, once she sails as his prize.
    const cls = `ship-bar ${ship.team}`;
    if (el.className !== cls) el.className = cls;
    el.style.display = visible ? 'block' : 'none';
    if (!visible) return;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    el.querySelector('.fill.water').style.width = `${ship.floodFrac * 100}%`;
  }

  clearShipBars() {
    for (const el of this.shipBars.values()) el.remove();
    this.shipBars.clear();
    for (const el of this.tallies.values()) el.remove();
    this.tallies.clear();
  }

  /**
   * The turn's tally over a ship (a line each for what she suffered), rising
   * and fading over a few seconds; `placeTally` keeps it over her as the glass moves.
   */
  tally(id, lines, cls = '') {
    this.tallies.get(id)?.remove();
    const box = document.createElement('div');
    box.className = 'tally-box';
    for (const text of lines) {
      const line = document.createElement('div');
      line.className = `popup tally ${cls}`;
      line.textContent = text;
      box.appendChild(line);
    }
    const gone = () => {
      box.remove();
      if (this.tallies.get(id) === box) this.tallies.delete(id);
    };
    box.lastChild.addEventListener('animationend', gone);
    setTimeout(gone, 5000); // in case the animation never runs
    this.labels.appendChild(box);
    // Its size, measured once, so the tallies can be kept apart without asking the page each frame.
    box.size = { w: Math.max(...[...box.children].map((l) => l.offsetWidth)), h: lines.length * 25 }; // a line is 25px high (.popup.tally)
    box.at = null;
    this.tallies.set(id, box);
  }

  /** Where a ship's tally wants to stand this frame: over her, at (x, y), its foot there. */
  placeTally(id, x, y, visible) {
    const box = this.tallies.get(id);
    if (box) box.at = visible ? { x, y } : null;
  }

  /**
   * Stands the tallies where `placeTally` put them, each lifted clear of any
   * below it (ships close aboard would otherwise write over each other) and
   * kept on the screen.
   */
  layoutTallies() {
    if (!this.tallies.size) return;
    const W = this.labels.clientWidth;
    const placed = [];
    const boxes = [...this.tallies.values()].sort((a, b) => (b.at?.y ?? 0) - (a.at?.y ?? 0));
    for (const box of boxes) {
      if (!box.at) { box.style.display = 'none'; continue; }
      const { w, h } = box.size;
      const x = Math.min(Math.max(box.at.x, w / 2 + 4), W - w / 2 - 4);
      let foot = Math.max(box.at.y, h + 4);
      for (let moved = true; moved;) {
        moved = false;
        for (const o of placed) {
          if (Math.abs(o.x - x) < (o.w + w) / 2 + 6 && foot > o.foot - o.h - 4 && foot - h < o.foot + 4) {
            foot = o.foot - o.h - 4; // stand on top of it
            moved = true;
          }
        }
      }
      placed.push({ x, foot, w, h });
      box.style.display = 'flex';
      box.style.transform = `translate(${x.toFixed(1)}px, ${foot.toFixed(1)}px)`;
    }
  }

  /**
   * A line of the battle's chatter, floating up over the map and fading.
   * Shown only while `chatter` is on (for now it's off: see the constructor).
   */
  popup(text, x, y, cls = '') {
    if (this.chatter) this.notice(text, x, y, cls);
  }

  /**
   * A word floating up over the map, shown whatever `chatter` says: kept for
   * telling a captain why a tap of his did nothing, and for each turn's tally.
   */
  notice(text, x, y, cls = '') {
    const el = document.createElement('div');
    el.className = `popup ${cls}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.labels.appendChild(el);
    // All of it on the screen, however near its edge the ship lies.
    const half = el.offsetWidth / 2 + 6;
    const wide = window.innerWidth;
    el.style.left = `${half * 2 > wide ? wide / 2 : Math.max(half, Math.min(wide - half, x))}px`;
    el.addEventListener('animationend', () => el.remove());
    setTimeout(() => el.remove(), 5000); // in case the animation never runs
  }
}
