// DOM heads-up display: health cards, turn/phase, buttons, hints, overlays,
// health bars that float over ships and damage pop-ups.

const $ = (sel) => document.querySelector(sel);

export class UI {
  constructor() {
    this.cards = {
      player: $('.card.player .fill'),
      enemy: $('.card.enemy .fill'),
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
      el.innerHTML = '<div class="fill"></div>';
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
    el.firstChild.style.width = `${(ship.health / ship.maxHealth) * 100}%`;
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
