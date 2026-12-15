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
    this.labels = $('#labels');
    this.shipBars = new Map();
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
    for (const team of Object.keys(this.cardEls)) this.cardEls[team].addEventListener('click', () => cb(team));
  }

  /** Water in the hold: frac 0 (dry) to 1 (founders); `rising` makes it pulse. */
  setWater(team, frac, rising) {
    const el = this.cards[team];
    const w = `${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%`;
    if (el.style.width !== w) el.style.width = w;
    el.classList.toggle('rising', !!rising);
    el.classList.toggle('critical', frac > 0.6);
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

  setGo({ enabled, label, progress = 0 }) {
    this.go.disabled = !enabled;
    if (label) this.goLabel.textContent = label;
    this.goProgress.style.width = `${progress * 100}%`;
  }

  showHint(text) {
    this.hint.textContent = text;
    this.hint.classList.remove('hidden');
  }

  hideHint() { this.hint.classList.add('hidden'); }

  hideOverlay() { this.overlay.classList.add('hidden'); }

  showResult(kind, turns, onAgain) {
    const titles = {
      win: ['Victory!', 'The Black Gannet slips beneath the waves.'],
      winStruck: ['Victory!', 'The Black Gannet strikes her colours. She is your prize.'],
      lose: ['Sunk!', 'The Kestrel is lost. Try a sharper course.'],
      loseStruck: ['Defeat', 'Too few hands left to fight her: the Kestrel strikes her colours.'],
      draw: ['Both Ships Lost', 'Neither crew will see port again.'],
    };
    const [h, p] = titles[kind];
    const cls = kind.startsWith('win') ? 'win' : kind.startsWith('lose') ? 'lose' : 'draw';
    this.overlay.innerHTML = `
      <div class="panel result-${cls}">
        <h2>${h}</h2>
        <p class="subtitle">${p}</p>
        <p class="subtitle">The battle lasted ${turns} turn${turns === 1 ? '' : 's'}.</p>
        <button class="btn" type="button">Sail Again</button>
      </div>`;
    this.overlay.classList.remove('hidden');
    this.overlay.querySelector('button').addEventListener('click', onAgain, { once: true });
  }

  /** Health bar floating above a ship. */
  shipBar(ship) {
    let el = this.shipBars.get(ship.id);
    if (!el) {
      el = document.createElement('div');
      el.className = `ship-bar ${ship.team}`;
      el.innerHTML = '<div class="track"><div class="fill water"></div></div><div class="track sails"><div class="fill sails"></div></div>';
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
    el.querySelector('.fill.sails').style.width = `${ship.sailFrac * 100}%`;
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
