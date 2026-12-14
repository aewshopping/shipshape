// DOM heads-up display: health cards, turn/phase, buttons, hints, overlays,
// health bars that float over ships and damage pop-ups.

const $ = (sel) => document.querySelector(sel);

export class UI {
  constructor() {
    this.cards = {
      player: $('.card.player .fill.hull'),
      enemy: $('.card.enemy .fill.hull'),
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
    this.hint = $('#hint');
    this.overlay = $('#overlay');
    this.labels = $('#labels');
    this.shipBars = new Map();
  }

  onGo(cb) { this.go.addEventListener('click', cb); }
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
  setAmmo(side, { name, chain, warn, enabled }) {
    const el = this.ammoBtns[side];
    el.disabled = !enabled;
    el.classList.toggle('chain', chain);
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

  setHealth(team, frac) {
    const el = this.cards[team];
    el.style.width = `${Math.max(0, frac) * 100}%`;
    el.classList.toggle('low', frac <= 0.5 && frac > 0.25);
    el.classList.toggle('critical', frac <= 0.25);
  }

  setSails(team, frac) {
    const el = this.sailCards[team];
    el.style.width = `${Math.max(0, frac) * 100}%`;
    el.classList.toggle('low', frac <= 0.5 && frac > 0.2);
    el.classList.toggle('critical', frac <= 0.2);
  }

  /** Speed read-out beside the ghost ship. */
  showSpeedTag(x, y, fromKnots, toKnots) {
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
    const text = toKnots <= 0 ? 'Dead in the water' : `${arrow}${toKnots} knots`;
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
      lose: ['Sunk!', 'The Kestrel is lost. Try a sharper course.'],
      draw: ['Both Ships Lost', 'Neither crew will see port again.'],
    };
    const [h, p] = titles[kind];
    this.overlay.innerHTML = `
      <div class="panel result-${kind}">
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
      el.innerHTML = '<div class="track"><div class="fill hull"></div></div><div class="track sails"><div class="fill sails"></div></div>';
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
    el.querySelector('.fill.hull').style.width = `${(ship.health / ship.maxHealth) * 100}%`;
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
