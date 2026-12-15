// DOM heads-up display: ship cards (water in the hold, sails), turn/phase,
// buttons, hints, overlays, bars that float over ships and damage pop-ups.

const $ = (sel) => document.querySelector(sel);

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
    this.grogBtns = {
      player: $('.card.player .grog-btn'),
      enemy: $('.card.enemy .grog-btn'),
    };
    this.crewEls = {
      player: $('.card.player .crew'),
      enemy: $('.card.enemy .crew'),
    };
    this.sailCards = {
      player: $('.card.player .fill.sails'),
      enemy: $('.card.enemy .fill.sails'),
    };
    this.speedTag = $('#speed-tag');
    this.fireBtns = {
      port: $('#btn-fire-port'),
      starboard: $('#btn-fire-starboard'),
    };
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
    this.hint = $('#hint');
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

  /** The start screen; `onPick('one' | 'two')` when a mode is chosen. */
  showTitle(onPick) {
    this.overlay.innerHTML = this.titleHTML;
    this.overlay.classList.remove('hidden', 'curtain');
    document.body.classList.add('title');
    this.overlay.querySelector('#btn-play1').addEventListener('click', () => onPick('one'), { once: true });
    this.overlay.querySelector('#btn-play2').addEventListener('click', () => onPick('two'), { once: true });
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
   * Battle settings, before the battle: the admirals' names (one, or two for a
   * two-player game) and the hands aboard each ship. Fleets, terrain and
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
          <h3>${two ? 'Admirals' : 'Your admiral'}</h3>
          ${admiral('player', 'Kestrel')}
          ${two ? admiral('enemy', 'Black Gannet') : `
          <div class="admiral enemy cpu">
            <span class="pennant" aria-hidden="true"></span>
            <span class="admiral-ship">Black Gannet</span>
            <span class="cpu-name">The computer</span>
          </div>`}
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
    for (const team of two ? ['player', 'enemy'] : ['player']) {
      inputs[team] = root.querySelector(`.admiral.${team} input`);
      inputs[team].value = names[team];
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

  /** Restart takes two taps: the first arms it for a few seconds. */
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
    for (const side of Object.keys(this.fireBtns)) this.fireBtns[side].addEventListener('click', () => cb(side));
  }
  onAmmo(cb) {
    for (const side of Object.keys(this.ammoBtns)) this.ammoBtns[side].addEventListener('click', () => cb(side));
  }
  /** The 🥃 on a ship's card: `cb(team)` to serve out (or countermand) her grog. */
  onGrog(cb) {
    for (const [team, el] of Object.entries(this.grogBtns)) {
      el.addEventListener('click', (e) => {
        e.stopPropagation(); // not a tap on the card
        cb(team);
      });
    }
  }

  /**
   * A ship's grog: 'ready' to serve, 'ordered' this turn (only ever shown to
   * her own captain), or 'used' once served; `enabled` while her captain plans.
   */
  setGrog(team, { state, enabled }) {
    const el = this.grogBtns[team];
    el.disabled = !enabled;
    for (const s of ['ready', 'ordered', 'used']) el.classList.toggle(s, s === state);
  }

  /** Hands left of those she sailed with, on her card; a woozy face while they've had their grog. */
  setCrew(team, { alive, complement, drunk, level }) {
    const el = this.crewEls[team];
    const icon = drunk ? '🥴' : '👤';
    const text = `${alive}/${complement}`;
    const [i, n] = el.children;
    if (i.textContent !== icon) i.textContent = icon;
    if (n.textContent !== text) n.textContent = text;
    el.classList.toggle('warn', level === 'warn');
    el.classList.toggle('bad', level === 'bad');
    el.classList.toggle('drunk', drunk);
  }

  /** Update a Fire button: status text, armed state, reload bar. */
  setGun(side, { status, armed = false, enabled = true, progress = 1 }) {
    const el = this.fireBtns[side];
    el.disabled = !enabled;
    el.classList.toggle('armed', armed);
    const st = el.querySelector('.fire-status');
    if (st.textContent !== status) st.textContent = status;
    el.querySelector('.fire-reload').style.width = `${Math.max(0, Math.min(1, progress)) * 100}%`;
  }

  /** Update a side's shot button. `warn` = guns must be drawn and reloaded. */
  setAmmo(side, { name, kind, warn, enabled }) {
    const el = this.ammoBtns[side];
    el.disabled = !enabled;
    el.classList.toggle('chain', kind === 'chain');
    el.classList.toggle('grape', kind === 'grape');
    el.classList.toggle('warn', warn);
    const n = el.querySelector('.ammo-name');
    if (n.textContent !== name) n.textContent = name;
  }
  onView(cb) { this.viewBtn.addEventListener('click', cb); }
  onSound(cb) { this.soundBtn.addEventListener('click', cb); }

  setSound(on) {
    this.soundBtn.querySelector('.icon').textContent = on ? '🔊' : '🔇';
    this.soundBtn.classList.toggle('off', !on);
  }

  setViewName(name) {
    this.viewBtn.title = `Camera: ${name}`;
  }

  /** Tap a ship's card to see her condition. */
  onCard(cb) {
    for (const team of Object.keys(this.cardEls)) {
      const el = this.cardEls[team];
      el.addEventListener('click', () => cb(team));
      el.addEventListener('keydown', (e) => {
        if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        e.stopPropagation(); // not Set Sail
        cb(team);
      });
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

  setSails(team, frac) {
    const el = this.sailCards[team];
    const w = `${(Math.max(0, frac) * 100).toFixed(1)}%`;
    if (el.style.width === w) return;
    el.style.width = w;
    el.classList.toggle('low', frac <= 0.5 && frac > 0.2);
    el.classList.toggle('critical', frac <= 0.2);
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

  showHint(text) {
    this.hint.textContent = text;
    this.hint.classList.remove('hidden');
  }

  hideHint() { this.hint.classList.add('hidden'); }

  hideOverlay() { this.overlay.classList.add('hidden'); }

  /**
   * The end of a battle. `title`/`text`/`cls` say how it went; `lines` are
   * extra lines (crew left, the score so far). Sail Again replays the same
   * mode; Menu goes back to the start screen.
   */
  showResult({ title, text, cls, lines = [] }, onAgain, onMenu) {
    const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    this.overlay.innerHTML = `
      <div class="panel result-${cls}">
        <h2>${esc(title)}</h2>
        <p class="subtitle">${esc(text)}</p>
        ${lines.map((l) => `<p class="subtitle">${esc(l)}</p>`).join('')}
        <div class="btn-row">
          <button class="btn again" type="button">Sail Again</button>
          <button class="btn alt menu" type="button">Menu</button>
        </div>
      </div>`;
    this.overlay.classList.remove('hidden', 'curtain');
    this.overlay.querySelector('.again').addEventListener('click', onAgain, { once: true });
    this.overlay.querySelector('.menu').addEventListener('click', onMenu, { once: true });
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
