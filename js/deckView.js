// The ship's condition panel: the figures a captain wants at a glance, for
// either ship. Water in the hold, hands left, guns (a pip for each, loaded,
// loading or dismounted) and canvas, who has the helm, and every repair under
// way with how far it's got and how many hands are at it. Hidden until the
// player opens it. (To see the men themselves at work, zoom in on the map.)
//
// Everything here only reads the rules' state.

/** Which part of her a spot on deck is, by its distance along her (local x). */
function partOf(x) {
  if (x > 9) return 'bow';
  if (x < -9) return 'quarter';
  return 'waist';
}

/** What the sail on each mast is called. */
const SAIL_NAMES = ['foresail', 'mainsail', 'mizzen sail'];
const PUMP_NAMES = ['fore pump', 'after pump'];
/** Most repairs listed at once (fewer on a phone, to leave the sea in view); the rest are summed up in one line. */
const maxRepairs = () => (window.innerHeight < 720 ? 3 : 5);

export class DeckView {
  constructor() {
    this.panel = document.querySelector('#deck-panel');
    this.tabs = [...this.panel.querySelectorAll('.deck-tab')];
    this.values = {};
    for (const el of this.panel.querySelectorAll('[data-k]')) this.values[el.dataset.k] = el;
    this.bars = {};
    for (const el of this.panel.querySelectorAll('[data-bar]')) this.bars[el.dataset.bar] = el;
    this.pips = [];         // one per gun, built for the first ship shown
    this.rows = new Map();  // repair rows on show, by what's being repaired
    this.team = 'player';
    this.isOpen = false;
    this.onClose = null;
    this.tabs.forEach((t) => t.addEventListener('click', () => this.show(t.dataset.team)));
    this.panel.querySelector('.deck-close').addEventListener('click', () => this.close());
  }

  /** Open the panel on a ship (or switch to it). */
  show(team = this.team) {
    this.team = team;
    this.isOpen = true;
    this.panel.classList.remove('hidden');
    document.body.classList.add('deck-open');
    for (const t of this.tabs) t.classList.toggle('on', t.dataset.team === team);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.panel.classList.add('hidden');
    document.body.classList.remove('deck-open');
    this.onClose?.();
  }

  /** Open on `team`, or close if already showing it. */
  toggle(team = this.team) {
    if (this.isOpen && this.team === team) this.close();
    else this.show(team);
  }

  setNames(names) {
    for (const t of this.tabs) t.textContent = names[t.dataset.team];
  }

  update(ships) {
    if (!this.isOpen) return;
    const ship = ships.find((s) => s.team === this.team);
    if (!ship) return;
    this.#stats(ship);
    this.#guns(ship.board);
    this.#helm(ship);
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

  #bar(key, frac, cls) {
    const el = this.bars[key];
    const w = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`;
    if (el.style.width !== w) el.style.width = w;
    this.#cls(el, cls);
  }

  #stats(ship) {
    const b = ship.board;
    const net = b.inflow - b.pumping;
    const arrow = net > 0.05 ? ' ▲' : net < -0.05 && b.water > 0.5 ? ' ▼' : '';
    const flood = b.floodFrac;
    const water = flood > 0.6 || net > 0.05 ? 'bad' : flood > 0.3 ? 'warn' : '';
    this.#set('water', `${Math.round(flood * 100)}%${arrow}`, water);
    this.#bar('water', flood, water === 'bad' ? 'bad' : '');
    const crew = b.crewAlive;
    const hands = crew <= b.strikeAt + 4 ? 'bad' : crew < b.sailHands ? 'warn' : '';
    this.#set('crew', `${crew}/${b.complement}`, hands);
    this.#bar('crew', crew / b.complement, hands);
    const guns = b.workingGuns;
    this.#set('guns', `${guns}/${b.guns.length}`, guns <= 3 ? 'bad' : guns < b.guns.length ? 'warn' : '');
    const sail = Math.round(ship.sailFrac * 100);
    const sails = sail < 35 ? 'bad' : sail < 80 ? 'warn' : '';
    this.#set('sails', `${sail}%`, sails);
    this.#bar('sails', ship.sailFrac, sails);
    let flow;
    if (ship.sinking) flow = 'Foundering!';
    else if (ship.struck) flow = 'Colours struck';
    else if (b.inflow < 0.05 && b.water < 0.5) flow = 'Hold dry';
    else flow = `Leaking ${b.inflow.toFixed(1)}/s · Pumping ${b.pumping.toFixed(1)}/s`;
    const pumps = b.workingPumps;
    if (!ship.sinking && !ship.struck && pumps < b.pumps.length) flow += pumps ? ' · 1 pump left' : ' · No pumps!';
    this.#set('flow', flow, net > 0.05 || !pumps ? 'bad' : '');
    const jobs = b.jobCounts();
    for (const j of ['gun', 'pump', 'carpenter', 'rigger', 'musket', 'idle']) this.#set(`job-${j}`, `${jobs[j] ?? 0}`);
  }

  /** A pip for each gun, port's along the top and starboard's below: filled when loaded, struck through when lost. */
  #guns(b) {
    const box = this.values.pips;
    if (this.pips.length !== b.guns.length) {
      box.replaceChildren();
      const order = [...b.guns].sort((p, q) => (p.side === q.side ? q.x - p.x : p.side === 'port' ? -1 : 1));
      this.pips = order.map((g) => {
        const el = document.createElement('i');
        el.className = g.side;
        box.append(el);
        return { el, id: g.id, state: null };
      });
    }
    for (const pip of this.pips) {
      const g = b.guns[pip.id];
      const state = !g.working ? 'lost' : g.loaded === b.ammo[g.side] ? 'loaded' : '';
      if (state === pip.state) continue;
      pip.state = state;
      pip.el.className = `${g.side} ${state}`;
    }
  }

  /** Who has the helm: without a man at the wheel she can't steer. */
  #helm(ship) {
    const b = ship.board;
    const hand = b.helm.hand;
    let text;
    let cls = '';
    if (!ship.alive) text = b.captain.alive ? 'The captain stands by the wheel' : 'Her captain is dead';
    else if (hand?.captain) text = 'The captain has the helm';
    else if (hand) text = 'Captain killed: a hand has the helm';
    else {
      text = 'Nobody at the helm! She can’t steer';
      cls = 'bad';
    }
    this.#set('helm', text, cls);
  }

  /** Every repair under way: holes being plugged, pumps rebuilt, canvas mended. Masts lost for good come last. */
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
      work.push({ key: `h${h.id}`, kind: 'hole', what: `🔨 Leak, ${side} ${partOf(h.x)}`, frac: 1 - h.leak / Math.max(h.start, 1e-6), ...handsOn(h) });
    }
    for (const p of b.pumps) {
      if (!p.working) work.push({ key: `p${p.id}`, kind: 'pump', what: `🔨 Rebuilding the ${PUMP_NAMES[p.id] ?? 'pump'}`, frac: p.repair, ...handsOn(p) });
    }
    for (const m of b.masts) {
      if (m.up && m.cloth < 0.995) work.push({ key: `s${m.id}`, kind: 'sail', what: `⛵ Mending the ${SAIL_NAMES[m.id] ?? 'canvas'}`, frac: m.cloth, ...handsOn(m) });
    }
    for (const m of b.masts) {
      if (!m.up) work.push({ key: `m${m.id}`, kind: 'lost', what: `${m.name} gone by the board`, frac: null });
    }

    const list = this.values.repairs;
    const most = maxRepairs();
    const shown = work.slice(0, most);
    if (work.length > most) shown.push({ key: 'more', kind: 'lost', what: `…and ${work.length - most} more`, frac: null });
    if (!shown.length) shown.push({ key: 'none', kind: 'none', what: 'Nothing to repair', frac: null });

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
        el.className = w.kind === 'none' ? 'dr-none' : `dr ${w.kind}`;
        const what = document.createElement('span');
        what.className = 'dr-what';
        el.append(what);
        row = { el, what };
        if (w.frac != null) {
          row.hands = document.createElement('span');
          row.hands.className = 'dr-hands';
          const bar = document.createElement('span');
          bar.className = 'dr-bar';
          row.fill = document.createElement('i');
          bar.append(row.fill);
          el.prepend(bar);
          el.append(row.hands);
        }
        this.rows.set(w.key, row);
      }
      if (list.children[i] !== row.el) list.insertBefore(row.el, list.children[i] ?? null);
      if (row.what.textContent !== w.what) row.what.textContent = w.what;
      if (w.frac == null) return;
      const pct = Math.round(Math.max(0, Math.min(1, w.frac)) * 100);
      const width = `${pct}%`;
      if (row.fill.style.width !== width) row.fill.style.width = width;
      const hands = w.at ? `${pct}% · ${w.at} at it` : w.coming ? `${pct}% · coming` : `${pct}% · no hands`;
      if (row.hands.textContent !== hands) row.hands.textContent = hands;
      this.#cls(row.hands, w.at || w.coming ? '' : 'bad');
    });
  }
}
