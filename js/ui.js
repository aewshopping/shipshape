// DOM heads-up display: ship cards (water in the hold, sails), turn/phase,
// buttons, overlays, bars that float over ships and damage pop-ups.

const $ = (sel) => document.querySelector(sel);

/**
 * Little pictures of each kind of shot for the shot buttons, inked like the
 * map: a round ball; two half-balls joined by a bar (chain or bar shot, for
 * the rigging); a cluster of small balls (grape).
 */
const IRON = 'fill="#3a4148" stroke="#0c0f12" stroke-width="1.6"';
const SHINE = 'fill="#c9d3db"';
const SHOT_ICONS = {
  round: `<svg viewBox="-12 -12 24 24"><circle r="8.5" ${IRON}/><circle cx="-3" cy="-3.2" r="2.4" ${SHINE}/></svg>`,
  chain: `<svg viewBox="-14 -12 28 24"><path d="M-7 0H7" stroke="#0c0f12" stroke-width="4.4"/><path d="M-7 0H7" stroke="#8b949c" stroke-width="2"/>`
    + `<path d="M-7.5-7A7 7 0 0 0-7.5 7Z" ${IRON}/><path d="M7.5-7A7 7 0 0 1 7.5 7Z" ${IRON}/>`
    + `<circle cx="-10" cy="-2.5" r="1.4" ${SHINE}/><circle cx="9" cy="-3" r="1.4" ${SHINE}/></svg>`,
  grape: `<svg viewBox="-12 -12 24 24">${[[0, 0], [-5.5, -2], [5.5, -2], [-3, 4.8], [3, 4.8], [-2.6, -6.4], [2.8, -6.2]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" ${IRON}/><circle cx="${x - 1}" cy="${y - 1.1}" r="0.9" ${SHINE}/>`).join('')}</svg>`,
};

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
    this.boardBtn = $('#btn-board');
    this.ammoBtns = {
      port: $('#btn-ammo-port'),
      starboard: $('#btn-ammo-starboard'),
    };
    this.turnLabel = $('#turn-label');
    this.phaseLabel = $('#phase-label');
    this.go = $('#btn-go');
    this.goLabel = $('#btn-go .go-label');
    this.goProgress = $('#btn-go .go-progress');
    this.viewBtn = $('#btn-view');
    this.soundBtn = $('#btn-sound');
    this.restartBtn = $('#btn-restart');
    this.overlay = $('#overlay');
    this.titleHTML = this.overlay.innerHTML; // the start screen, to bring back from the menu
    this.youTag = $('.card.player .tag');
    this.labels = $('#labels');
    this.shipBars = new Map();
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

  /** Mark the card of the ship whose orders are being given (null: neither). */
  setActiveCard(team) {
    for (const [t, el] of Object.entries(this.cardEls)) el.classList.toggle('active', t === team);
  }

  /** The start screen (a picture and the choice of mode); `onPick('one' | 'two')` when a mode is chosen. */
  showTitle(onPick) {
    this.overlay.innerHTML = this.titleHTML;
    this.overlay.classList.remove('hidden', 'curtain');
    document.body.classList.add('title');
    this.overlay.querySelector('#btn-play1').addEventListener('click', () => onPick('one'), { once: true });
    this.overlay.querySelector('#btn-play2').addEventListener('click', () => onPick('two'), { once: true });
  }

  /** The canvas the start screen's picture is painted on, while it's shown. */
  titleCanvas() {
    return this.overlay.querySelector('.title-art');
  }

  /**
   * Two players: an opaque screen between captains, so neither sees the
   * other's orders. `onReady` when the captain whose turn it is takes the helm.
   */
  showHandover({ team, admiral, ship, other, turn, intro }, onReady) {
    this.overlay.innerHTML = `
      <div class="panel handover ${team}">
        <p class="subtitle">Turn ${turn}</p>
        <h2 class="team-${team}"></h2>
        <p class="subtitle"><span class="ship-line"></span><br><b class="look-away"></b></p>
        ${intro ? '<p class="subtitle small">You each plot your move and give your orders in secret. Then both ships sail at once and you watch together.</p>' : ''}
        <button class="btn" type="button">Take the Helm</button>
      </div>`;
    // Names are the players' own: set them as text, never as markup.
    this.overlay.querySelector('h2').textContent = admiral;
    this.overlay.querySelector('.ship-line').textContent = `The ${ship} awaits your orders.`;
    this.overlay.querySelector('.look-away').textContent = `${other}: look away!`;
    this.overlay.classList.remove('hidden');
    this.overlay.classList.add('curtain');
    document.body.classList.add('curtain');
    this.overlay.querySelector('button').addEventListener('click', onReady, { once: true });
  }

  /**
   * Battle settings, before the battle: the admirals' names (the Black Gannet's
   * is the computer's in a one-player game) and the hands aboard each ship. Fleets, terrain and
   * weather are shown greyed out, for later. `onStart({ names, crew })` sets
   * sail; `onBack()` returns to the start screen.
   */
  showSettings({ mode, names, crew, crewRange, nameMax }, onStart, onBack) {
    const two = mode === 'two';
    const admiral = (team, ship) => `
        <label class="admiral ${team}">
          <span class="pennant" aria-hidden="true"></span>
          <span class="admiral-ship">${ship}</span>
          <input type="text" maxlength="${nameMax}" autocomplete="off" spellcheck="false" aria-label="Admiral of the ${ship}">
        </label>`;
    this.overlay.innerHTML = `
      <div class="panel settings">
        <p class="kicker">${two ? 'Two Players' : 'One Player'}</p>
        <h2>Muster for Battle</h2>
        <section class="set-block">
          <h3>Admirals</h3>
          ${admiral('player', 'Kestrel')}
          ${admiral('enemy', two ? 'Black Gannet' : 'Black Gannet (the computer)')}
        </section>
        <section class="set-block">
          <h3>Hands aboard each ship</h3>
          <div class="crew-set">
            <button class="step down" type="button" aria-label="Fewer hands">−</button>
            <output class="crew-num" aria-live="polite"></output>
            <button class="step up" type="button" aria-label="More hands">+</button>
            <div class="muster" aria-hidden="true"></div>
          </div>
        </section>
        <section class="set-block">
          <h3>Coming soon</h3>
          <div class="soon-row">
            <div class="soon-tile" aria-disabled="true"><span class="soon-icon">⛵</span><b>Fleets</b><span>1 ship each</span></div>
            <div class="soon-tile" aria-disabled="true"><span class="soon-icon">🏝️</span><b>Terrain</b><span>Open sea</span></div>
            <div class="soon-tile" aria-disabled="true"><span class="soon-icon">🌤️</span><b>Weather</b><span>Fair wind</span></div>
          </div>
        </section>
        <div class="btn-row">
          <button class="btn alt back" type="button">Back</button>
          <button class="btn sail" type="button">To Battle!</button>
        </div>
      </div>`;
    this.overlay.classList.remove('hidden', 'curtain');
    const root = this.overlay;
    const inputs = {};
    // The Black Gannet's admiral is the second player, or the computer in a one-player game.
    for (const [team, key] of [['player', 'player'], ['enemy', two ? 'enemy' : 'computer']]) {
      inputs[key] = root.querySelector(`.admiral.${team} input`);
      inputs[key].value = names[key];
    }
    // The hands aboard, shown as a muster of men on deck: one dot a man.
    let hands = crew;
    const num = root.querySelector('.crew-num');
    const muster = root.querySelector('.muster');
    const down = root.querySelector('.step.down');
    const up = root.querySelector('.step.up');
    const show = () => {
      num.textContent = hands;
      muster.replaceChildren(...Array.from({ length: hands }, () => document.createElement('i')));
      down.disabled = hands <= crewRange.min;
      up.disabled = hands >= crewRange.max;
    };
    down.addEventListener('click', () => { hands = Math.max(crewRange.min, hands - crewRange.step); show(); });
    up.addEventListener('click', () => { hands = Math.min(crewRange.max, hands + crewRange.step); show(); });
    show();
    const sail = () => onStart({ names: Object.fromEntries(Object.entries(inputs).map(([t, el]) => [t, el.value])), crew: hands });
    root.querySelector('.sail').addEventListener('click', sail, { once: true });
    root.querySelector('.back').addEventListener('click', onBack, { once: true });
    for (const el of Object.values(inputs)) {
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
  onBoard(cb) {
    this.boardBtn.addEventListener('click', cb);
  }
  onAmmo(cb) {
    for (const side of Object.keys(this.ammoBtns)) this.ammoBtns[side].addEventListener('click', () => cb(side));
  }
  /**
   * The Fire button: whether she fires as she bears (one order for both
   * batteries), and under it each battery's count (port on the left,
   * starboard on the right) and what the count means.
   */
  setFire({ armed, enabled }) {
    const el = this.fireBtn;
    el.disabled = !enabled;
    el.classList.toggle('armed', armed);
    const title = el.querySelector('.fire-title');
    const text = armed ? 'Fire as she bears' : 'Hold fire';
    if (title.textContent !== text) title.textContent = text;
  }

  /**
   * A side's shot button: a picture of the shot inside a ring that sweeps
   * round in the side's colour as her next gun loads (`reload`, 0-1), and a
   * badge (`count`): guns ready to fire, or while none are, the seconds until
   * the next. It glows when a gun on that side is ready, and gets a gold
   * border when guns must be drawn and reloaded with the new shot.
   */
  setAmmo(side, { name, kind, warn, enabled, reload = 1, count = '', ready = false }) {
    const el = this.ammoBtns[side];
    el.disabled = !enabled;
    if (el.dataset.kind !== kind) {
      el.dataset.kind = kind;
      el.querySelector('.ammo-ico').innerHTML = SHOT_ICONS[kind] ?? SHOT_ICONS.round;
      el.setAttribute('aria-label', `${side === 'port' ? 'Port' : 'Starboard'}: ${name}. Tap to change.`);
    }
    el.classList.toggle('warn', warn);
    el.classList.toggle('ready', ready);
    el.style.setProperty('--reload', Math.max(0, Math.min(1, reload)).toFixed(3));
    const badge = el.querySelector('.ammo-count');
    if (badge.textContent !== count) badge.textContent = count;
    badge.classList.toggle('wait', !ready);
  }

  /** The grapple and board-or-defend toggles. */
  setBoarding({ grapple, board, enabled }) {
    this.grappleBtn.disabled = !enabled;
    this.boardBtn.disabled = !enabled;
    this.grappleBtn.classList.toggle('on', grapple);
    this.grappleBtn.setAttribute('aria-pressed', String(grapple));
    this.boardBtn.classList.toggle('on', board);
    this.boardBtn.setAttribute('aria-pressed', String(board));
    const word = this.boardBtn.querySelector('.order-word');
    const text = board ? 'Board' : 'Defend';
    if (word.textContent !== text) word.textContent = text;
  }

  onView(cb) { this.viewBtn.addEventListener('click', cb); }
  onSound(cb) { this.soundBtn.addEventListener('click', cb); }

  setSound(on) {
    this.soundBtn.querySelector('.icon').textContent = on ? '🔊' : '🔇';
    this.soundBtn.classList.toggle('off', !on);
  }

  setViewName(name) {
    this.viewBtn.title = `Telescope: ${name} (V)`;
  }

  /** Tap a ship's card to see her condition. */
  onCard(cb) {
    for (const team of Object.keys(this.cardEls)) {
      const el = this.cardEls[team];
      el.addEventListener('click', () => cb(team));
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

  setTurn(n) { this.turnLabel.textContent = `Turn ${n}`; }
  setPhase(text) { this.phaseLabel.textContent = text; }

  /** The big button: Set Sail when planning; while a turn plays out, `speed` makes it the watch-speed control. */
  setGo({ enabled, label, progress = 0, speed = false }) {
    this.go.disabled = !enabled;
    this.go.classList.toggle('speed', speed);
    if (label) this.goLabel.textContent = label;
    this.goProgress.style.width = `${progress * 100}%`;
  }


  hideOverlay() { this.overlay.classList.add('hidden'); }

  /**
   * The end of a battle. `title`/`text`/`cls` say how it went; `lines` are
   * extra lines (crew left, the score so far). Sail Again replays the same
   * mode; Menu goes back to the start screen. `prize`, if the winner may
   * choose what to do with the ship he has taken: { name, canSplit, aboard,
   * max, sail(n), scuttle() }. With the ships still lashed together
   * (`canSplit`) he also chooses how many of his men (out of `max`) go
   * aboard her as her prize crew.
   */
  showResult({ title, text, cls, lines = [], prize = null }, onAgain, onMenu) {
    const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    this.overlay.innerHTML = `
      <div class="panel result-${cls}${prize ? ' has-prize' : ''}">
        <h2>${esc(title)}</h2>
        <p class="subtitle">${esc(text)}</p>
        ${lines.map((l) => `<p class="subtitle">${esc(l)}</p>`).join('')}
        ${prize ? `<div class="prize">
          <p class="prize-q"></p>
          <div class="prize-crew${prize.canSplit ? '' : ' hidden'}">
            <span>Prize crew</span>
            <button class="step less" type="button" aria-label="Fewer hands">−</button>
            <b class="prize-n"></b>
            <button class="step more" type="button" aria-label="More hands">+</button>
          </div>
          <div class="btn-row">
            <button class="btn prize-sail" type="button">⛵ Sail her</button>
            <button class="btn alt prize-scuttle" type="button">🔥 Scuttle her</button>
          </div>
        </div>` : ''}
        <div class="btn-row">
          <button class="btn again" type="button">Sail Again</button>
          <button class="btn alt menu" type="button">Menu</button>
        </div>
      </div>`;
    this.overlay.classList.remove('hidden', 'curtain');
    this.overlay.querySelector('.again').addEventListener('click', onAgain, { once: true });
    this.overlay.querySelector('.menu').addEventListener('click', onMenu, { once: true });
    if (!prize) return;
    const box = this.overlay.querySelector('.prize');
    box.querySelector('.prize-q').textContent = `The ${prize.name} is yours. Sail her as a prize, or scuttle her?`;
    let n = Math.max(1, Math.min(prize.max, prize.aboard || Math.ceil(prize.max / 2)));
    const show = () => {
      box.querySelector('.prize-n').textContent = `${n} of ${prize.max + 1}`;
      box.querySelector('.less').disabled = n <= 1;
      box.querySelector('.more').disabled = n >= prize.max;
    };
    show();
    box.querySelector('.less').addEventListener('click', () => { n = Math.max(1, n - 1); show(); });
    box.querySelector('.more').addEventListener('click', () => { n = Math.min(prize.max, n + 1); show(); });
    const done = (msg) => {
      box.replaceChildren(Object.assign(document.createElement('p'), { className: 'subtitle prize-done', textContent: msg }));
    };
    box.querySelector('.prize-sail').addEventListener('click', () => {
      prize.sail(n);
      done(prize.canSplit ? `She sails as your prize, with ${n} of your hands aboard her.` : 'She sails as your prize.');
    }, { once: true });
    box.querySelector('.prize-scuttle').addEventListener('click', () => {
      prize.scuttle();
      done('She goes to the bottom, and her people take to a raft.');
    }, { once: true });
  }

  /** The water in her hold, in a small bar floating above a ship. */
  shipBar(ship) {
    let el = this.shipBars.get(ship.id);
    if (!el) {
      el = document.createElement('div');
      el.className = `ship-bar ${ship.team}`;
      el.innerHTML = '<div class="track"><div class="fill water"></div></div>';
      this.labels.appendChild(el);
      this.shipBars.set(ship.id, el);
    }
    return el;
  }

  placeShipBar(ship, x, y, visible) {
    const el = this.shipBar(ship);
    el.style.display = visible ? 'block' : 'none';
    if (!visible) return;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    el.querySelector('.fill.water').style.width = `${ship.floodFrac * 100}%`;
  }

  clearShipBars() {
    for (const el of this.shipBars.values()) el.remove();
    this.shipBars.clear();
  }

  popup(text, x, y, cls = '') {
    const el = document.createElement('div');
    el.className = `popup ${cls}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.labels.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }
}
