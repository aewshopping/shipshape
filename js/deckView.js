// The ship's condition panel: what a captain wants at a glance, for the ship
// on show on a card, drawn rather than written where a picture says it
// quicker. The water in her hold (with where it stood when she last set sail)
// and her leaks against her pumps; hands left against where she strikes; each
// gun, port and starboard; each mast and the canvas on it. Then one line of
// warning when something is badly wrong, and the repairs under way, with how
// far each has got. Hidden until the player opens it. (To see the men
// themselves at work, zoom in on the map.)
//
// Behind a button, for the captain of the ship on show, the crew orders: the
// order in which her hands take up their duties, which he can rearrange.
//
// Everything here only reads the rules' state; a new order of duties is
// handed to the game (`orders.set`) to give.

import { DUTIES, HOLD, MASTS } from './config.js';

/** Which part of her a spot on deck is, by its distance along her (local x). */
function partOf(x) {
  if (x > 9) return 'bow';
  if (x < -9) return 'quarter';
  return 'waist';
}

const SAIL_NAMES = ['Foresail', 'Mainsail', 'Mizzen sail'];
/** How tall each mast stands on the panel, against the tallest: by her share of the canvas. */
const MAST_HEIGHT = MASTS.map((m) => m.area / Math.max(...MASTS.map((n) => n.area)));
const PUMP_NAMES = ['Fore pump', 'After pump'];
/** Each duty in the crew orders: its icon and name. */
const DUTY_INFO = {
  pumps: { icon: '💧', name: 'Pumps' },
  boarding: { icon: '⚔️', name: 'Boarding party' },
  repel: { icon: '🛡️', name: 'Repel boarders' },
  activeGuns: { icon: '💥', name: 'Active guns' },
  idleGuns: { icon: '⚫', name: 'Idle guns' },
  leaks: { icon: '🔨', name: 'Plug leaks' },
  pumpRepair: { icon: '🛠️', name: 'Mend pumps' },
  rigging: { icon: '⛵', name: 'Mend sails' },
  surgeon: { icon: '🩺', name: 'Surgeons' },
  muskets: { icon: '🎯', name: 'Muskets' },
};
/** Most repair rows at once (fewer on a phone, to leave the sea in view). */
const maxRepairs = () => (window.innerHeight < 720 ? 3 : 4);
const sameOrder = (a, b) => a.length === b.length && a.every((d, i) => d === b[i]);
const handsText = (n) => (n === 1 ? '1 hand' : `${n} hands`);
const pct = (f) => `${(Math.max(0, Math.min(1, f)) * 100).toFixed(1)}%`;
/** Set a style property only when it changes, so an unchanged panel is never touched. */
const style = (el, prop, value) => {
  if (el.style[prop] !== value) el.style[prop] = value;
};

export class DeckView {
  constructor() {
    this.panel = document.querySelector('#deck-panel');
    this.title = this.panel.querySelector('.deck-title');
    this.names = { player: '', enemy: '' };
    this.tank = {
      fill: this.panel.querySelector('.tank-fill'),
      mark: this.panel.querySelector('.tank-mark'),
      in: this.panel.querySelector('.flow-in'),
      out: this.panel.querySelector('.flow-out'),
    };
    this.gauge = { fill: this.panel.querySelector('.gauge-fill'), mark: this.panel.querySelector('.gauge-mark') };
    this.pipKey = '';        // the guns last drawn, so the pips are rebuilt only when one is lost
    this.mastKey = '';       // likewise the masts
    this.main = this.panel.querySelector('.deck-main');
    this.ordersBox = this.panel.querySelector('.deck-orders');
    this.moreBtn = this.panel.querySelector('.deck-more');
    this.resetBtn = this.panel.querySelector('.do-reset');
    this.list = this.panel.querySelector('.do-list');
    this.values = {};
    for (const el of this.panel.querySelectorAll('[data-k]')) this.values[el.dataset.k] = el;
    this.rows = new Map();   // repair rows on show, by what's being repaired
    this.duties = new Map(); // crew-order rows, by duty
    this.orderKey = '';      // the order and lock last shown, to touch the page only on a change
    this.team = 'player';
    this.isOpen = false;
    this.sub = false;        // showing the crew orders rather than her condition
    this.ship = null;        // the ship on show, as of the last update
    this.onClose = null;
    // Set by the game: may the captain at the screen see `ship`'s crew orders
    // and change them ('edit'), only see them ('view'), or neither (null); and give new ones.
    this.orders = { can: () => null, set: () => {} };

    this.panel.querySelector('.deck-close').addEventListener('click', () => this.close());
    this.moreBtn.addEventListener('click', () => this.#openOrders(true));
    this.panel.querySelector('.do-back').addEventListener('click', () => this.#openOrders(false));
    this.resetBtn.addEventListener('click', () => this.#give([...DUTIES], null));
    this.#buildDuties();
  }

  /** Open the panel on the ship on show on `team`'s card (or switch to her). */
  show(team = this.team) {
    if (team !== this.team) this.#openOrders(false);
    this.team = team;
    this.isOpen = true;
    this.panel.classList.remove('hidden');
    document.body.classList.add('deck-open');
    this.#title();
  }

  /** Her name over the panel, in her side's colour. */
  #title() {
    const name = this.names[this.team] ?? '';
    if (this.title.textContent !== name) this.title.textContent = name;
    if (this.title.dataset.team !== this.team) this.title.dataset.team = this.team;
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.#openOrders(false);
    this.panel.classList.add('hidden');
    document.body.classList.remove('deck-open');
    this.onClose?.();
  }

  /** Open on `team`, or close if already showing it. */
  toggle(team = this.team) {
    if (this.isOpen && this.team === team) this.close();
    else this.show(team);
  }

  /** The names of the ships on show on each side's card ({ player, enemy }). */
  setNames(names) {
    this.names = { ...names };
    this.#title();
  }

  /**
   * Refresh the open panel: `shown` is the ship on show on each side's card
   * ({ player, enemy }); `marks` the water in each ship's hold when she last set sail.
   */
  update(shown, marks = new Map()) {
    if (!this.isOpen) return;
    const ship = shown[this.team];
    if (!ship) return;
    this.ship = ship;
    const can = this.orders.can(ship);
    this.moreBtn.classList.toggle('hidden', !can);
    if (this.sub && !can) this.#openOrders(false);
    if (this.sub) {
      this.#duties(ship.board, can === 'edit');
      return;
    }
    this.#stats(ship, marks.get(ship));
    this.#repairs(ship.board);
  }

  #set(key, text, cls) {
    const el = this.values[key];
    if (!el) return;
    if (el.textContent !== text) el.textContent = text;
    this.#cls(el, cls);
  }

  /** Mark an element 'bad' or 'warn' (or neither), touching the page only when it changes. */
  #cls(el, cls) {
    if (cls === undefined || el.dataset.cls === cls) return;
    el.dataset.cls = cls;
    el.classList.remove('bad', 'warn');
    if (cls) el.classList.add(cls);
  }

  /** The four gauges, and the one thing most worth a warning, if anything is. */
  #stats(ship, mark) {
    const b = ship.board;
    const rising = b.inflow - b.pumping > 0.05;
    this.#hold(b, rising, mark);
    const crew = b.crewAlive;
    const crewCls = crew <= b.strikeAt + 4 ? 'bad' : crew < b.sailHands ? 'warn' : '';
    this.#set('crew', `${crew}`, crewCls);
    style(this.gauge.fill, 'width', pct(crew / b.complement));
    style(this.gauge.mark, 'left', pct(b.strikeAt / b.complement));
    this.#cls(this.gauge.fill, crewCls);
    this.#guns(b);
    this.#masts(b);

    let alert = '';
    let cls = 'bad';
    const boarders = b.onDeck().filter((c) => c.alive && c.team !== ship.team).length;
    const held = b.prisoners.length;
    if (ship.sinking) alert = '🌊 Foundering!';
    else if (ship.captured) alert = '⚑ Carried by boarders';
    else if (ship.struck) alert = '⚑ Struck her colours';
    else if (boarders) alert = `⚔️ ${boarders} boarder${boarders === 1 ? '' : 's'} on deck!`;
    else if (!b.helm.hand) alert = '☸ Nobody at the helm!';
    else if (!b.workingPumps && (b.inflow > 0.05 || b.water > 0.5)) alert = '💧 Both pumps wrecked!';
    else if (rising) alert = '💧 Leaks beating the pumps';
    else if (ship.lash) {
      alert = ship.lash.ram ? '💥 Locked by the ram' : '⚓ Grappled';
      cls = 'warn';
    } else if (!b.captain.alive) {
      alert = '☠ Captain killed';
      cls = 'warn';
    } else if (held) {
      alert = `⛓ ${held} prisoner${held === 1 ? '' : 's'} below`;
      cls = 'warn';
    }
    this.values.alert.classList.toggle('hidden', !alert);
    if (alert) this.#set('alert', alert, cls);
  }

  /**
   * The water in her hold: a tank filled to the level now, with a white mark
   * where it stood when she last set sail; and under it her leaks (blue, from
   * the left) against her pumps (green, from the right), pushing against each
   * other: whichever is ahead of the middle mark is winning.
   */
  #hold(b, rising, mark) {
    const flood = b.floodFrac;
    const cls = flood > 0.6 || rising ? 'bad' : flood > 0.3 ? 'warn' : '';
    this.#set('water', `${Math.round(flood * 100)}%`, cls);
    style(this.tank.fill, 'width', pct(flood));
    this.#cls(this.tank.fill, cls);
    const marked = mark != null && Math.abs(mark - b.water) > 0.2;
    this.tank.mark.classList.toggle('hidden', !marked);
    if (marked) style(this.tank.mark, 'left', pct(mark / HOLD.capacity));
    const inflow = b.inflow;
    const out = b.pumping;
    const both = inflow + out;
    style(this.tank.in, 'width', pct(both > 0.01 ? inflow / both : 0));
    style(this.tank.out, 'width', pct(both > 0.01 ? out / both : 0));
  }

  /** A pip for each gun, port in a row above starboard, bow to the right: lit while she can fire it. */
  #guns(b) {
    const box = this.values['gun-pips'];
    const guns = [...b.guns].sort((p, q) => (p.side === q.side ? p.x - q.x : p.side === 'port' ? -1 : 1));
    const key = guns.map((g) => (g.working ? 1 : 0)).join('');
    if (key === this.pipKey && box.children.length) return;
    this.pipKey = key;
    box.replaceChildren(...guns.map((g) => {
      const pip = document.createElement('i');
      pip.className = `pip ${g.side}${g.working ? '' : ' lost'}`;
      return pip;
    }));
    box.style.gridTemplateColumns = `repeat(${guns.length / 2}, 1fr)`;
    const working = b.workingGuns;
    box.setAttribute('aria-label', `${working} of ${guns.length} guns working`);
  }

  /** Her masts, fore to mizzen: each as tall as her share of canvas, filled by the cloth left on it; a fallen one a stump. */
  #masts(b) {
    const box = this.values.masts;
    const key = b.masts.map((m) => (m.up ? Math.round(m.cloth * 50) : 'x')).join();
    if (key === this.mastKey && box.children.length) return;
    this.mastKey = key;
    if (box.children.length !== b.masts.length) {
      box.replaceChildren(...b.masts.map(() => {
        const el = document.createElement('span');
        el.className = 'mast';
        el.append(document.createElement('i'));
        return el;
      }));
    }
    b.masts.forEach((m, i) => {
      const el = box.children[i];
      const tall = MAST_HEIGHT[i] ?? 1;
      const cloth = m.up ? m.cloth : 0;
      el.classList.toggle('down', !m.up);
      el.classList.toggle('torn', m.up && cloth < 0.5);
      style(el, 'height', m.up ? pct(tall) : '22%');
      style(el.firstChild, 'height', pct(cloth));
    });
    const sail = Math.round(b.sailFrac * 100);
    box.setAttribute('aria-label', `${b.mastsUp} of ${b.masts.length} masts standing; ${sail}% of her canvas drawing`);
  }

  /**
   * Every repair under way: holes being plugged (the side in its own colour),
   * pumps rebuilt, canvas mended; each a bar filling as the work goes on, with
   * a figure for each hand at it (a runner while they're on their way, a
   * gold hourglass while nobody is). Fallen masts are on the masts gauge.
   */
  #repairs(b) {
    const work = [];
    const handsOn = (target) => {
      let at = 0;
      let coming = 0;
      for (const c of b.crew) {
        if (!c.alive || c.task?.target !== target) continue;
        if (c.atPost) at++;
        else coming++;
      }
      return { at, coming };
    };
    const holes = b.holes.filter((h) => !h.patched && h.leak > 0).sort((p, q) => q.leak - p.leak);
    for (const h of holes) {
      const side = h.y >= 0 ? 'starboard' : 'port';
      work.push({ key: `h${h.id}`, kind: 'hole', icon: '🔨', side, what: `${partOf(h.x)} leak`, frac: 1 - h.leak / Math.max(h.start, 1e-6), ...handsOn(h) });
    }
    for (const p of b.pumps) {
      if (!p.working) work.push({ key: `p${p.id}`, kind: 'pump', icon: '🛠️', what: PUMP_NAMES[p.id] ?? 'Pump', frac: p.repair, ...handsOn(p) });
    }
    for (const m of b.masts) {
      if (m.up && m.cloth < 0.995) work.push({ key: `s${m.id}`, kind: 'sail', icon: '⛵', what: SAIL_NAMES[m.id] ?? 'Canvas', frac: m.cloth, ...handsOn(m) });
    }

    const list = this.values.repairs;
    const most = maxRepairs();
    const shown = work.length > most ? work.slice(0, most - 1) : work;
    if (work.length > most) {
      const n = work.length - shown.length;
      shown.push({ key: `more${n}`, kind: 'lost', what: `+ ${n} more`, frac: null });
    }

    const keep = new Set(shown.map((w) => w.key));
    for (const [key, row] of this.rows) {
      if (keep.has(key)) continue;
      row.el.remove();
      this.rows.delete(key);
    }
    shown.forEach((w, i) => {
      let row = this.rows.get(w.key);
      if (!row) {
        const el = document.createElement('div');
        el.className = `dr ${w.kind}`;
        const what = document.createElement('span');
        what.className = 'dr-what';
        if (w.icon) {
          const icon = document.createElement('span');
          icon.className = 'dr-ico';
          icon.setAttribute('aria-hidden', 'true');
          icon.textContent = w.icon;
          what.append(icon);
        }
        if (w.side) {
          const side = document.createElement('span');
          side.className = `dr-side ${w.side}`;
          side.textContent = w.side === 'port' ? 'Port' : 'Starboard';
          what.append(side, ` ${w.what}`);
        } else {
          what.append(w.what);
        }
        el.append(what);
        row = { el };
        if (w.frac != null) {
          const bar = document.createElement('span');
          bar.className = 'dr-bar';
          row.fill = document.createElement('i');
          bar.append(row.fill);
          row.hands = document.createElement('span');
          row.hands.className = 'dr-hands';
          el.prepend(bar);
          el.append(row.hands);
        }
        this.rows.set(w.key, row);
      }
      if (list.children[i] !== row.el) list.insertBefore(row.el, list.children[i] ?? null);
      if (w.frac == null) return;
      style(row.fill, 'width', pct(w.frac));
      const hands = w.at ? (w.at <= 3 ? '👤'.repeat(w.at) : `👤×${w.at}`) : w.coming ? '🏃' : '⏳';
      if (row.hands.textContent !== hands) {
        row.hands.textContent = hands;
        row.hands.title = w.at ? `${handsText(w.at)} at work` : w.coming ? 'Hands on their way' : 'Waiting for hands';
      }
      this.#cls(row.hands, w.at || w.coming ? '' : 'warn');
    });
  }

  // ------------------------------------------------------------ crew orders

  /** Show the crew orders in place of her condition, or go back. */
  #openOrders(on) {
    if (this.sub === on) return;
    this.sub = on;
    this.main.classList.toggle('hidden', on);
    this.ordersBox.classList.toggle('hidden', !on);
    if (on && this.ship) this.#duties(this.ship.board, this.orders.can(this.ship) === 'edit', true);
  }

  /** A row for each duty: its place, icon and name, the hands at it now, and buttons to move it up or down. */
  #buildDuties() {
    const button = (label, text, fn) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'do-move';
      el.textContent = text;
      el.setAttribute('aria-label', label);
      el.addEventListener('click', fn);
      return el;
    };
    for (const duty of DUTIES) {
      const info = DUTY_INFO[duty];
      const li = document.createElement('li');
      li.className = 'do-row';
      const num = document.createElement('span');
      num.className = 'do-num';
      const ico = document.createElement('span');
      ico.className = 'do-ico';
      ico.textContent = info.icon;
      ico.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.className = 'do-text';
      const name = document.createElement('span');
      name.className = 'do-name';
      name.textContent = info.name;
      const hands = document.createElement('span');
      hands.className = 'do-hands';
      text.append(name, hands);
      const up = button(`Move ${info.name.toLowerCase()} up`, '▲', () => this.#move(duty, -1));
      const down = button(`Move ${info.name.toLowerCase()} down`, '▼', () => this.#move(duty, 1));
      li.append(num, ico, text, up, down);
      this.list.append(li);
      this.duties.set(duty, { li, num, hands, up, down, count: null });
    }
  }

  /** Move a duty one place up (-1) or down (+1) the order. */
  #move(duty, by) {
    const order = [...(this.ship?.board.duties ?? [])];
    const i = order.indexOf(duty);
    const j = i + by;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    this.#give(order, duty);
  }

  /** Give the ship a new order of duties and show it, sliding the rows that moved. */
  #give(order, moved) {
    if (!this.ship || this.orders.can(this.ship) !== 'edit') return;
    const before = new Map([...this.duties].map(([d, r]) => [d, r.li.getBoundingClientRect().top]));
    this.orders.set(this.ship, order);
    this.#duties(this.ship.board, true, true);
    for (const [d, r] of this.duties) {
      const dy = before.get(d) - r.li.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) continue;
      r.li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
    }
    if (moved) this.duties.get(moved).li.scrollIntoView({ block: 'nearest' });
    if (moved) this.duties.get(moved).li.animate([{ backgroundColor: 'rgba(255, 207, 90, 0.4)' }, { backgroundColor: 'rgba(255, 255, 255, 0.07)' }], { duration: 600, easing: 'ease-out' });
  }

  /** Put the rows in the ship's order, with the hands at each duty now. */
  #duties(b, editable, force = false) {
    const order = b.duties;
    const key = `${order.join()}|${editable}`;
    if (force || key !== this.orderKey) {
      this.orderKey = key;
      order.forEach((d, i) => {
        const r = this.duties.get(d);
        if (this.list.children[i] !== r.li) this.list.insertBefore(r.li, this.list.children[i] ?? null);
        r.num.textContent = `${i + 1}`;
        r.up.disabled = !editable || i === 0;
        r.down.disabled = !editable || i === order.length - 1;
      });
      this.ordersBox.classList.toggle('locked', !editable);
      this.resetBtn.disabled = !editable || sameOrder(order, DUTIES);
      this.#set('order-note', editable ? 'Top jobs get hands first' : 'Change them while you plot her course');
    }
    const counts = b.dutyCounts();
    for (const [d, r] of this.duties) {
      const n = counts[d] ?? 0;
      if (r.count === n) continue;
      r.count = n;
      r.hands.textContent = handsText(n);
    }
  }
}
