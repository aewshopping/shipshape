// The ship's condition panel: what a captain wants at a glance, for the ship
// on show on a card, drawn rather than written where a picture says it
// quicker. The water in her hold (with where it stood when she last set sail),
// her leaks against her pumps, and how much of her deck is burnt or burning; hands left
// against where she strikes; each gun, port and starboard; each mast and the canvas on it. Then one line of
// warning when something is badly wrong, and the repairs under way, a picture
// each (a leak, a pump, a sail, a fallen man the surgeons may yet save) in a
// ring that fills as the work goes on. Hidden until the player opens it. (To
// see the men themselves at work, zoom in on the map.)
//
// Behind a button, for any ship on show, the enemy's too, the crew orders: the
// order in which her hands take up their duties, which her own captain can
// rearrange while he plans (a step at a time by its arrows, or dragged by its grip), and under each duty, at a tap, the men at it: each
// by name, his legs, how he moves and fights now, and the enemies he has
// brought down.
//
// Beside her name, for the captain giving orders to his own ship: the robot
// captain (the computer sails and fights her for him) and the fleets, a card
// where he drags his ships into a fleet, behind a flagship.
//
// Everything here only reads the rules' state; a new order of duties is
// handed to the game (`orders.set`) to give, and so are her own captain and
// the fleets (`command`).

import { DUTIES, FIRE, FURNACE, HOLD, SURGEON, SKILLS, skillDoes, servesFor, TURN_TIME, knotsOf } from './config.js';
import { fitness, legsOf, workLeft, driveOf } from './shipboard.js';
import { fightStrength, handsAtHome, crewByDuty, muster, outnumbered } from './boarding.js';
import { portrait } from './crewArt.js';
import { DISMOUNTED, LEAK, LEAKS, PUMP, WALL, SAIL, SHOT_ICONS, UNKNOWN, WHEEL, FLEET_ICON, SHIP_ICON, FLAME, HEAVE, OVERBOARD, AXE, JURY_MAST, PLANK, DUTY_ICONS, BOAT, HAND, SKILL_ICONS, TRUMPET } from './icons.js';

/** Which part of her a spot on deck is, by its distance along her (local x): her bow and quarter are a quarter of her length from her middle. */
function partOf(x, plan) {
  const reach = (9 / 34) * plan.length;
  if (x > reach) return 'bow';
  if (x < -reach) return 'quarter';
  return 'waist';
}

/** The canvas a mast carries, by its name. */
const SAIL_NAMES = { Foremast: 'Foresail', Mainmast: 'Mainsail', Mizzen: 'Mizzen sail' };
const sailName = (m) => SAIL_NAMES[m.name] ?? 'Canvas';
/** Her pumps by name: fore and after on a frigate; with more, larboard and starboard of each. */
function pumpName(b, p) {
  const fore = p.x > 0;
  const pair = b.pumps.filter((q) => (q.x > 0) === fore).length > 1;
  if (b.pumps.length === 1) return 'Pump';
  return `${pair ? (p.y < 0 ? 'Port ' : 'Starboard ') : ''}${fore ? 'fore' : 'after'} pump`.replace(/^./, (ch) => ch.toUpperCase());
}
/** Each duty in the crew orders, by name (its picture is in `DUTY_ICONS`). */
const DUTY_NAMES = {
  helm: 'Helm',
  firefighters: 'Firefighters',
  pumps: 'Pumps',
  marines: 'Marines',
  activeGuns: 'Active guns',
  stokers: 'Shot carriers',
  idleGuns: 'Idle guns',
  carpenters: 'Carpenters',
  swabbers: 'Swabbers',
  bailers: 'Bailers',
  oars: 'Oars',
  surgeon: 'Surgeons',
  muskets: 'Sharpshooters',
  idlers: 'Idlers',
  // Outside the captain's order: listed, without a place or arrows, only while anyone is at them.
  grapple: 'Grapples',
  transfer: 'Going across',
};
/** The hands' work that stands outside the captain's order of duties, listed above it. */
const EXTRA = ['grapple', 'transfer'];
/**
 * A ship from above, for the guns to stand in: a flat stern and straight sides, drawn by the span's own border, and
 * this pointed bow at its right, stretched to the room there is.
 */
const HULL_OUTLINE = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 1C42 1 78 20 99 50C78 80 42 99 0 99" vector-effect="non-scaling-stroke"/></svg>';
/** How much of her hold a leak fills in a turn, from which it's pictured spouting, and from which bursting in (`LEAKS`). */
const LEAK_STEPS = [0.05, 0.1];
/** Each kind of repair: its picture (a leak's is by how much it lets in now) and the colour its ring fills in. */
const REPAIR = {
  hole: { icon: LEAKS[0], ring: '#5ab4ff' },
  pump: { icon: PUMP, ring: '#e0a020' },
  sail: { icon: SAIL, ring: '#f2ead4' },
  helm: { icon: WHEEL, ring: '#e0a868' },
  wreck: { icon: AXE, ring: '#c9d3db' },
  jury: { icon: JURY_MAST, ring: '#e0a868' },
  deck: { icon: PLANK, ring: '#c9a06a' },
  furnace: { icon: DUTY_ICONS.stokers, ring: '#ff9a24' },
  fallen: { ring: '#ff6b5f' },
};
/** A modifier as the crew list shows it: ×1, ×0.75, ×1.1. */
const times = (f) => `×${Number(f.toFixed(2))}`;
const sameOrder = (a, b) => a.length === b.length && a.every((d, i) => d === b[i]);
/** Duties no neutral's crew are ever given: they don't fight. */
const NO_FIGHT = ['muskets', 'marines'];
/** Duties there's no call for in a battery: nothing to bail, and no wreckage nor guns to go over the side. */
const SHIPS_WORK = ['bailers', 'swabbers'];
/** The duties her crew orders list: only those she has the gear for (oars, a wheel, pumps, guns, a shot furnace). */
const shownDuties = (b) => b.duties.filter((d) => !(NO_FIGHT.includes(d) && b.crew[0]?.team === 'neutral') && (d !== 'oars' || b.plan.benches.length)
  && (d !== 'stokers' || b.plan.furnaces.length) && (!b.plan.fort || !SHIPS_WORK.includes(d)) && (d !== 'helm' || b.plan.wheel) && (d !== 'pumps' || b.pumps.length)
  && ((d !== 'activeGuns' && d !== 'idleGuns') || b.guns.length));
/**
 * Dragging a duty up or down the list: holding it this many pixels or nearer to the list's top or bottom edge scrolls
 * the list, the faster the nearer the edge (or past it), up to this many pixels a second.
 */
const SCROLL_EDGE = 56;
const SCROLL_PACE = 620;
const SCROLL_WAIT = 0.35; // seconds held still at an edge before it scrolls
const handsText = (n) => (n === 1 ? '1 hand' : `${n} hands`);
/** Seconds of work left, short enough for a badge: 1s to 99s, then whole minutes. */
const clockText = (s) => (s < 99.5 ? `${Math.max(1, Math.ceil(s))}s` : `${Math.round(s / 60)}m`);
const pct = (f) => `${(Math.max(0, Math.min(1, f)) * 100).toFixed(1)}%`;
/** Set a style property only when it changes, so an unchanged panel is never touched. */
const style = (el, prop, value) => {
  if (el.style[prop] !== value) el.style[prop] = value;
};

export class DeckView {
  constructor() {
    this.panel = document.querySelector('#deck-panel');
    this.title = this.panel.querySelector('.deck-title');
    this.titleName = this.title.querySelector('.deck-name');
    this.titleKind = this.title.querySelector('.deck-kind');
    this.titleSkills = this.title.querySelector('.deck-skills');
    this.speed = this.panel.querySelector('.deck-speed');
    this.names = { player: '', enemy: '' };
    this.tank = {
      fill: this.panel.querySelector('.tank-fill'),
      mark: this.panel.querySelector('.tank-mark'),
      flow: this.panel.querySelector('.flow'),
      segs: [],    // a bar for each leak and each pump drawing water, by key
    };
    this.burn = {
      charred: this.panel.querySelector('.burn-charred'),
      scorched: this.panel.querySelector('.burn-scorched'),
      lit: this.panel.querySelector('.burn-lit'),
      mark: this.panel.querySelector('.burn-mark'),
      bar: this.panel.querySelector('.burn'),
    };
    this.lift = null;        // a duty being dragged to a new place (`#liftDuty`)
    this.boats = this.panel.querySelector('.ds-boats');
    this.gauge = { fill: this.panel.querySelector('.gauge-fill'), mark: this.panel.querySelector('.gauge-mark') };
    this.gunTiles = [];      // a tile for each gun, port then starboard, aft to bow
    this.mastKey = '';       // likewise the masts
    this.main = this.panel.querySelector('.deck-main');
    this.ordersBox = this.panel.querySelector('.deck-orders');
    this.moreBtn = this.panel.querySelector('.deck-more');
    this.resetBtn = this.panel.querySelector('.do-reset');
    this.list = this.panel.querySelector('.do-list');
    this.values = {};
    for (const el of this.panel.querySelectorAll('[data-k]')) this.values[el.dataset.k] = el;
    this.rows = new Map();   // repair pictures on show, by what's being repaired
    this.duties = new Map(); // crew-order rows, by duty
    this.opened = new Set(); // duties whose men are listed under them
    this.orderKey = '';      // the order and lock last shown, to touch the page only on a change
    this.team = 'player';
    this.isOpen = false;
    this.sub = false;        // showing the crew orders rather than her condition
    this.ship = null;        // the ship on show, as of the last update
    this.onClose = null;
    // Set by the game: may the captain at the screen see `ship`'s crew orders
    // and change them ('edit'), only see them ('view'), or neither (null); and give new ones.
    // `heave(ship, gun, on)` orders a gun over the side as she sails, or takes the order back.
    this.orders = { can: () => null, set: () => {}, heave: () => {} };
    // Set by the game: how many of a ship's people are on a raft in the water, from her going down.
    this.adrift = () => 0;
    // Set by the game too: what the captain at the screen may command of `ship` beside her name (null:
    // nothing; else { robot (her own captain has her), lock (why he may not hand her over, if so),
    // fleets (whether he may form fleets) }); hand her to her own captain or take her back; a side's
    // ships and fleets ({ ships: [{ id, name, robot }], buckets: [{ flag, ships, formed }], more (room for
    // another) }); move a ship (by id) into a fleet's flagship's place (`f<i>`), its line (`b<i>`) or out of
    // any (`pool`), which answers a word for the captain if it can't be done; dissolve a fleet; and add a
    // place for another (`add`, answering a word if there's no room).
    this.command = { can: () => null, robot: () => {}, fleets: () => null, move: () => '', dissolve: () => {}, add: () => '' };
    this.robotBtn = this.panel.querySelector('.deck-robot');
    this.fleetBtn = this.panel.querySelector('.deck-fleets');
    const pictures = { LEAK, PUMP, WALL, FLAME, HAND, SAIL, TRUMPET, BOAT, FURNACE: DUTY_ICONS.stokers };
    for (const el of this.panel.querySelectorAll('[data-pix]')) el.innerHTML = pictures[el.dataset.pix];
    this.steps = [...this.panel.querySelectorAll('.deck-step')];
    // Set by the game: turn the panel to the ship before (-1) or after (1) the one on show.
    this.onStep = null;
    for (const el of this.steps) el.addEventListener('click', () => this.onStep?.(Number(el.dataset.by)));
    this.robotBtn.querySelector('.pix').innerHTML = WHEEL;
    this.fleetBtn.querySelector('.pix').innerHTML = FLEET_ICON;
    this.fleetBox = this.panel.querySelector('.deck-fleet');
    this.fleetBody = this.panel.querySelector('.fl-body');
    this.fleetNote = this.panel.querySelector('.fl-note');
    this.fleetOpen = false;  // showing the fleets rather than her condition
    this.fleetKey = '';      // the fleets as last shown
    this.picked = null;      // a ship tapped on the fleet card, to be tapped into her place
    this.drag = null;        // a ship being dragged on it
    this.robotBtn.addEventListener('click', () => {
      if (this.ship && !this.robotBtn.disabled) this.command.robot(this.ship);
      this.fleetKey = '';
    });
    this.fleetBtn.addEventListener('click', () => this.#openFleet(!this.fleetOpen));
    this.panel.querySelector('.fl-back').addEventListener('click', () => this.#openFleet(false));
    this.#fleetInput();

    // Asking before a gun goes over the side: a tap on her tile, then Yes.
    const ask = this.panel.querySelector('.heave-ask');
    this.ask = { box: ask, q: ask.querySelector('.heave-q'), gun: null, ship: null };
    ask.querySelector('.heave-yes').addEventListener('click', () => {
      if (this.ask.gun) this.orders.heave(this.ask.ship, this.ask.gun, true);
      this.#asking(null);
    });
    ask.querySelector('.heave-no').addEventListener('click', () => this.#asking(null));

    this.panel.querySelector('.deck-close').addEventListener('click', () => this.close());
    this.moreBtn.addEventListener('click', () => this.#openOrders(true));
    this.panel.querySelector('.do-back').addEventListener('click', () => this.#openOrders(false));
    this.resetBtn.addEventListener('click', () => this.#give([...DUTIES], null));
    this.#buildDuties();
  }

  /** Open the panel on the ship on show on `team`'s card (or switch to her). */
  show(team = this.team) {
    if (team !== this.team) {
      this.#openOrders(false);
      this.#openFleet(false);
    }
    this.team = team;
    this.isOpen = true;
    this.panel.classList.remove('hidden');
    document.body.classList.add('deck-open');
    this.#title();
  }

  /** Her name over the panel, in her side's colour, and after it what sort of ship she is. */
  #title() {
    const name = this.names[this.team] ?? '';
    const kind = this.kinds?.[this.team] ?? '';
    if (this.titleName.textContent !== name) this.titleName.textContent = name;
    if (this.titleKind.textContent !== kind) this.titleKind.textContent = kind;
    if (this.title.dataset.team !== this.team) this.title.dataset.team = this.team;
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.#openOrders(false);
    this.#openFleet(false);
    this.panel.classList.add('hidden');
    document.body.classList.remove('deck-open');
    this.onClose?.();
  }

  /** Open on `team`, or close if already showing it. */
  toggle(team = this.team) {
    if (this.isOpen && this.team === team) this.close();
    else this.show(team);
  }

  /** What her captain's good at, in the campaign, a picture each after her name: gone the moment he falls. */
  #handAt(skills) {
    const of = Object.entries(skills).join();
    if (this.titleSkills.dataset.of === of) return;
    this.titleSkills.dataset.of = of;
    this.titleSkills.innerHTML = Object.entries(skills).map(([k, level]) => `<i title="${SKILLS[k].name}: ${skillDoes(k, level)}">${SKILL_ICONS[k]}</i>`).join('');
  }

  /** The names of the ships on show on each side's card ({ player, enemy }), and their kinds of ship. */
  setNames(names, kinds = {}) {
    this.names = { ...names };
    this.kinds = { ...kinds };
    this.#title();
  }

  /**
   * Refresh the open panel: `shown` is the ship on show on each side's card
   * ({ player, enemy }); `marks` the water in each ship's hold when she last set sail.
   */
  update(shown, marks = new Map()) {
    this.#handAt(shown[this.team]?.board.skills ?? {});
    if (!this.isOpen) return;
    const ship = shown[this.team];
    if (!ship) return;
    if (this.ship !== ship) this.#foldAll(); // another ship's card: no list left open from the last
    this.ship = ship;
    this.panel.classList.toggle('fort', ship.fort); // a battery has no hold, no sails and no way on it
    const cmd = this.command.can(ship);
    this.#head(cmd);
    // Her speed through the water, in knots, whichever part of the panel is open.
    const knots = `${knotsOf(ship.alive ? Math.abs(ship.speed + ship.drawn) : 0)}`;
    if (this.speed.firstChild.textContent !== knots) this.speed.firstChild.textContent = knots;
    if (this.fleetOpen && !cmd?.fleets) this.#openFleet(false);
    if (this.fleetOpen) {
      this.#fleet();
      return;
    }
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
    this.#fire(b);
    // Her hands; grappled with others of her side, those of them all as well, which is what her striking mark goes by; and
    // with the enemy, both sides' in all the ships, as that's what decides who yields (the mark: how few hers can be against so many).
    const crew = handsAtHome(ship);
    const all = muster(ship);
    const joined = all.mates.length > 1, against = ship.alive && all.foes > 0;
    const [hands, least, full] = against ? [all.hands, all.share * all.foes, Math.max(all.hands, all.foes, all.mates.reduce((n, s) => n + s.board.complement, 0))] : joined ? [all.hands, all.least, all.mates.reduce((n, s) => n + s.board.complement, 0)] : [crew, ship.fort ? 0 : b.strikeAt, b.complement]; // (a battery never strikes for want of hands)
    const yielding = ship.alive && outnumbered(all);
    const crewCls = yielding || hands <= least + 4 ? 'bad' : crew < b.sailHands ? 'warn' : '';
    // Gone down: how many of her people are out there on a raft.
    const adrift = ship.sinking || ship.exploded ? this.adrift(ship) : 0;
    this.#set('crew', adrift ? `${adrift} ${ship.fort ? 'got clear' : 'on a raft'}` : against ? `${hands} v ${all.foes}` : joined ? `${crew} of ${hands}` : `${crew}`, adrift ? 'bad' : crewCls);
    // Her boats aboard, of those she sailed with.
    const carries = ship.stats.boats ?? 0, gone = ship.sinking || ship.exploded;
    this.boats.classList.toggle('hidden', !carries || gone);
    this.#set('boats', ship.boats < carries ? `${ship.boats}/${carries}` : `${carries}`, ship.boatsLost ? 'bad' : ship.boats < carries ? 'warn' : '');
    const said = `Her boats: ${ship.boats} of ${carries} aboard${ship.boatsLost ? `, ${ship.boatsLost} lost` : ''}`;
    if (this.boats.title !== said) this.boats.title = said;
    style(this.gauge.fill, 'width', pct((adrift || hands) / full));
    style(this.gauge.mark, 'left', pct(least / full));
    this.#cls(this.gauge.fill, adrift ? 'bad' : crewCls);
    this.#guns(ship);
    this.#masts(b);
    if (ship.fort) {
      this.#walls(b);
      // Its furnaces: the balls in them that are red hot.
      const fires = b.furnaces;
      const lit = fires.filter((f) => f.working).length;
      const hot = fires.reduce((n, f) => n + f.balls.filter((x) => x.t >= FURNACE.heat).length, 0);
      this.#set('hotName', fires.length > 1 ? 'Shot furnaces' : 'Shot furnace', '');
      this.#set('hot', !fires.length ? 'None' : !lit ? 'Smashed' : `${hot} red hot`, !fires.length || lit === fires.length ? '' : lit ? 'warn' : 'bad');
    }

    let alert = '';
    let cls = 'bad';
    const boarders = b.onDeck().filter((c) => c.alive && c.team !== ship.team).length;
    const held = b.prisoners.length;
    if (ship.exploded) alert = '💥 Blown up';
    else if (ship.sinking) alert = ship.rafted ? '🌊 Gone down' : '🌊 Foundering!';
    else if (ship.escaped) {
      alert = '⛵ Got clear away';
      cls = 'warn';
    }
    else if (ship.spiked) alert = '🔨 Its guns are spiked';
    else if (ship.fort && ship.alive && !b.crewAlive) alert = 'Empty: nobody to fire its guns';
    else if (ship.captured) alert = '⚑ Carried by boarders';
    else if (ship.struck) alert = `⚑ Struck ${ship.fort ? 'its' : 'her'} colours`;
    else if (b.blaze?.fuse != null) alert = `💥 ${ship.fort ? 'Its' : 'Her'} magazine is going!`;
    else if (b.blaze?.alight) alert = `🔥 Afire: ${Math.max(1, Math.round(b.blaze.shares.lit * 100))}% of ${ship.fort ? 'it' : 'her deck'}`;
    else if (yielding) alert = `⚑ ${all.hands} against ${all.foes}: about to yield!`;
    else if (boarders) alert = `⚔️ ${boarders} boarder${boarders === 1 ? '' : 's'} on deck!`;
    else if (!b.helm.working && b.plan.wheel) alert = '☸ Helm shot away!';
    else if (!b.helmed) alert = '☸ Nobody at the helm!';
    else if (b.pumps.length && !b.workingPumps && (b.inflow > 0.05 || b.water > 0.5)) {
      alert = `💧 ${b.pumps.length === 1 ? 'Pump' : b.pumps.length === 2 ? 'Both pumps' : 'All pumps'} wrecked!`;
    }
    else if (ship.settled) alert = '⚓ Settled: pump her out';
    else if (ship.lash) {
      alert = `${ship.lash.ram ? '💥 Locked by the ram' : '⚓ Grappled'}${all.foes ? `: ${all.hands} hands to ${all.foes}` : ''}`;
      cls = 'warn';
    } else if (ship.ground) {
      // On the bottom: she works off by heading for deeper water.
      alert = '⚓ Aground: steer for deeper water';
      cls = 'warn';
    } else if (b.captain && !b.captain.alive) {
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
    if (marked) style(this.tank.mark, 'left', pct(mark / b.plan.hold));
    this.#flow(b);
  }

  /**
   * A battery's walls, in place of a ship's hold: a bar for each section of the front, as they stand left to right
   * before its guns, and at either end narrower ones for that side's, the furthest back outermost. As a mast's does with her
   * canvas, each falls as its section is worn away, down to an empty outline once it's down. The walls drawn about the gun
   * tiles open there too.
   */
  #walls(b) {
    const box = this.values.walls;
    if (box.children.length !== b.walls.length) {
      box.replaceChildren(...b.walls.map((w) => {
        const el = document.createElement('span');
        el.innerHTML = '<i></i>';
        el.classList.toggle('side', w.face === 'side');
        if (b.plan.splay) {
          // A bastion's are in their order already, and the one at its point stands a little apart from either side's.
          el.classList.toggle('point', !w.s);
          return el;
        }
        // In a row round it from the back of the left side to the back of the right.
        el.style.order = String(w.face === 'bow' ? 0 : w.y0 < 0 ? Math.round(w.x0) - 100 : 100 - Math.round(w.x0));
        const next = w.face === 'side' && !b.walls.some((o) => o.face === 'side' && o.x0 > w.x0); // to the front
        if (next) el.classList.add(w.y0 < 0 ? 'left' : 'right');
        return el;
      }));
    }
    b.walls.forEach((w, k) => {
      const el = box.children[k];
      el.classList.toggle('worn', w.left < 0.5);
      style(el.firstChild, 'height', pct(w.down ? 0 : w.left));
      this.gunWalls[k]?.classList.toggle('down', w.down);
    });
    const down = b.walls.filter((w) => w.down).length;
    const title = `Its walls, a section before each gun ${b.plan.splay ? 'and one at the point and at each end' : 'and two down each side'}: ${Math.round(b.wallFrac * 100)}% of it stands${down ? `, ${down} ${down === 1 ? 'section' : 'sections'} down` : ''}. Each ball it stops wears it, and one that’s down stops nothing`;
    if (box.title !== title) {
      box.title = title;
      box.setAttribute('aria-label', title);
    }
  }

  /**
   * Her leaks against her pumps, as one bar: a blue length for each leak,
   * stacked from the left, and a green one for each pump drawing water (and one for her bailers),
   * stacked from the right, together making up the whole. Whichever side
   * reaches past the middle mark is winning.
   */
  #flow(b) {
    const leaks = b.holes.filter((h) => !h.patched && h.leak > 0.001).map((h) => ({ key: `h${h.id}`, cls: 'in', v: h.leak, what: `${h.y >= 0 ? 'Starboard' : 'Port'} ${partOf(h.x, b.plan)} leak` }));
    const pumps = b.pumps.filter((p) => p.working && p.crew > 0).map((p) => ({ key: `p${p.id}`, cls: 'out', v: Math.min(p.crew, HOLD.pumpCrew) * HOLD.pumpRate * b.boon('pump'), what: pumpName(b, p) }));
    // Her bailers with their buckets: one block for them all.
    const bail = b.bailing > 0 ? [{ key: 'bail', cls: 'out', v: b.bailing, what: `Bailing (${b.crew.filter((c) => c.alive && c.atPost && c.job === 'bailer').length} hands)` }] : [];
    const all = [...leaks, ...pumps, ...bail];
    const total = all.reduce((n, x) => n + x.v, 0);
    const box = this.tank.flow;
    const segs = this.tank.segs;
    // Keep each bar's element while its leak or pump is there, so it slides rather than jumps.
    const want = new Set(all.map((x) => x.key));
    for (let i = segs.length - 1; i >= 0; i--) {
      if (want.has(segs[i].key)) continue;
      segs[i].el.remove();
      segs.splice(i, 1);
    }
    let fromLeft = 0;
    let fromRight = 0;
    for (const x of all) {
      let seg = segs.find((g) => g.key === x.key);
      if (!seg) {
        const el = document.createElement('i');
        el.className = `seg ${x.cls}`;
        el.title = x.what;
        box.append(el);
        seg = { key: x.key, el };
        segs.push(seg);
      }
      if (seg.el.title !== x.what) seg.el.title = x.what;
      const share = total > 0.01 ? x.v / total : 0;
      if (x.cls === 'in') {
        style(seg.el, 'left', pct(fromLeft));
        fromLeft += share;
      } else {
        style(seg.el, 'right', pct(fromRight));
        fromRight += share;
      }
      style(seg.el, 'width', pct(share));
    }
  }

  /**
   * Her deck, the whole of it across the bar: from the left what's charred through (black), what the part-burnt squares
   * come to (brown), then what's alight now (flame), and the rest still sound. The mark stands where those together set off her magazine
   * (`FIRE.magazine`), or, with no powder aboard, where the charred part burns through to the sea (`FIRE.gutted`).
   * It's a share of her whole deck, so the mark stays put and the fire comes to it.
   */
  #fire(b) {
    const { lit, burnt, scorched } = b.blaze?.shares ?? { lit: 0, burnt: 0, scorched: 0 };
    style(this.burn.charred, 'width', pct(burnt));
    style(this.burn.scorched, 'left', pct(burnt));
    style(this.burn.scorched, 'width', pct(scorched));
    style(this.burn.lit, 'left', pct(burnt + scorched));
    style(this.burn.lit, 'width', pct(lit));
    style(this.burn.mark, 'left', pct(b.powder ? FIRE.magazine : FIRE.gutted));
    const share = (f) => `${Math.max(1, Math.round(f * 100))}%`;
    const words = [burnt + scorched > 0 ? `${share(burnt + scorched)} burnt` : '', lit > 0 ? `${share(lit)} alight` : ''].filter(Boolean).join(', ');
    this.#set('fire', words || (b.stone ? 'Stone: it won’t burn' : 'Deck sound'), '');
    const title = `Her deck: charred through (black), part burnt (brown), alight (flame) and still sound. ${b.powder
      ? `At the mark, ${Math.round(FIRE.magazine * 100)}% of it burnt or alight, the fire reaches her magazine and she blows up`
      : `No powder aboard to blow up: charred to the mark, ${Math.round(FIRE.gutted * 100)}%, she burns through and fills`}`;
    if (this.burn.bar.title !== title) this.burn.bar.title = title;
  }

  /**
   * A tile for each gun, port in a row above starboard, bow to the right. A gun
   * loaded with her side's shot shows it in a full ring; one loading, the shot
   * going in (dim) in a ring that fills as it goes, with the seconds left; one
   * drawing the other shot to load hers, that shot in a gold ring; a dismounted
   * gun a red cross. On a ship whose orders the viewer can't see, a gun shows
   * only what's in it, never the shot her captain has chosen: one loading shows a
   * question mark.
   */
  #guns(ship) {
    const b = ship.board;
    const box = this.values.guns;
    if (this.gunTiles.length !== b.guns.length || this.gunPlan !== b.plan) {
      // Her broadsides in two rows, aft to the left, and her bow guns at the right in the narrowing of her bows: a
      // pair abreast, port and starboard, and one on her keel ahead of them. All inside the outline of a ship from
      // above, the same for every kind of her.
      this.gunPlan = b.plan;
      const per = b.plan.guns.length;
      const bows = b.guns.filter((g) => g.side === 'bow');
      const fort = !!b.plan.fort;
      const flank = bows.some((g) => Math.abs(g.y) > 0.1) ? 1 : 0;
      const ahead = bows.some((g) => Math.abs(g.y) <= 0.1) ? 1 : 0;
      // (A battery's stand in one row behind its parapet, as you'd see them with the enemy at the top.)
      box.classList.toggle('line', fort);
      box.style.setProperty('--cols', fort ? b.guns.length : per + flank + ahead);
      // A bastion's likewise, those of its left-hand side and then its right, a narrow column between for its point and one at either end.
      const splay = !!b.plan.splay;
      const each = b.plan.faceGuns.length / 2;
      box.style.gridTemplateColumns = splay ? `8px repeat(${each}, var(--cell)) 14px repeat(${each}, var(--cell)) 8px` : '';
      box.classList.toggle('bastion', splay);
      box.style.setProperty('--bows', flank + ahead);
      const order = [...b.guns].sort((p, q) => (p.side === q.side ? p.x - q.x : p.side === 'port' ? -1 : 1));
      this.gunTiles = order.map((g) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = `gun ${g.side}`;
        // Sister ships share a plan, and so these tiles: the gun tapped is the one there on the ship on show.
        el.addEventListener('click', () => this.#tapGun(this.ship?.board.guns.find((q) => q.id === g.id)));
        if (fort) {
          el.style.gridColumn = String(!splay ? g.index + 1 : g.side === 'port' ? each - g.index + 1 : each + g.index + 3);
          el.style.gridRow = '2';
        } else if (g.side === 'bow') {
          const keel = Math.abs(g.y) <= 0.1;
          el.style.gridColumn = String(per + (keel ? flank : 0) + 1);
          el.style.gridRow = keel ? '1 / span 2' : g.y < 0 ? '1' : '2';
          if (!keel) el.classList.add(g.y < 0 ? 'larboard' : 'starboard-bow');
        } else {
          el.style.gridColumn = String(g.index + 1);
          el.style.gridRow = g.side === 'port' ? '1' : '2';
        }
        el.innerHTML = '<span class="gun-ring"><span class="gun-ico"></span></span><b class="gun-t"></b>';
        return { at: g.side + g.index, el, ico: el.querySelector('.gun-ico'), t: el.querySelector('.gun-t'), pic: null, state: '' };
      });
      const hull = document.createElement('span');
      hull.className = 'gun-hull';
      hull.setAttribute('aria-hidden', 'true');
      hull.innerHTML = HULL_OUTLINE;
      const none = document.createElement('span');
      none.className = 'gun-none';
      none.textContent = 'No guns';
      // The walls of a battery, over each of its guns and down either side of them (`#walls`).
      this.gunWalls = !fort ? [] : b.walls.map((w, k) => {
        const el = document.createElement('span');
        if (splay) {
          el.className = 'gun-wall';
          el.style.gridColumn = String(k + 1);
        } else if (w.face === 'side') el.className = `gun-side ${w.y0 < 0 ? 'left' : 'right'}${b.walls.some((o) => o.face === 'side' && o.x0 > w.x0) ? ' aft' : ''}`;
        else {
          el.className = `gun-wall${k ? '' : ' first'}${k < b.guns.length - 1 ? '' : ' last'}`;
          el.style.gridColumn = String(k + 1);
        }
        return el;
      });
      box.replaceChildren(hull, ...this.gunWalls, ...this.gunTiles.map((tile) => tile.el), ...(b.guns.length ? [] : [none]));
    }
    const W = b.weight;
    const what = !b.guns.length ? 'She carries no guns' : ship.fort ? 'Its guns, left to right' : ship.plan.mortar ? 'Her mortar' : ship.bowOnly ? 'Her bow guns, port to starboard' : `Her ${W.pounds}-pounders (${W.name.toLowerCase()} guns), port above, starboard below, bow to the right`;
    const edit = this.orders.can(ship) === 'edit';
    const title = `${what}: ${ship.plan.mortar ? 'its shell' : 'the shot in each'}, or the seconds until it's loaded; a red cross is dismounted${edit && !ship.fort ? '; tap one to heave her over the side' : ''}`;
    if (box.title !== title) box.title = title;
    box.classList.toggle('can', edit && !ship.fort);
    if (this.ask.gun && (!edit || this.ask.ship !== ship || !this.#heavable(ship, this.ask.gun))) this.#asking(null);
    const mine = !!this.orders.can(ship);
    const marked = mine ? new Set(ship.orders.heave) : new Set();
    const bySpot = new Map(b.guns.map((g) => [g.side + g.index, g]));
    for (const tile of this.gunTiles) {
      const g = bySpot.get(tile.at);
      const want = b.ammo[g.side];
      let state = 'ready';
      let kind = g.loaded;
      let f = 1;
      let secs = '';
      if (g.over) {
        state = 'over';
        kind = '';
        f = 0;
      } else if (g.heave) {
        // Going over the side: the ring fills as her swabbers run her out.
        state = 'heave';
        kind = '';
        f = g.heave.f;
      } else if (marked.has(g.id)) {
        state = 'marked';
        kind = '';
        f = 0;
      } else if (!g.working) {
        state = 'lost';
        kind = '';
        f = 0;
      } else if (!g.loaded || (mine && !servesFor(g.loaded, want))) {
        state = g.loaded ? 'swap' : 'empty';
        kind = g.loaded || (mine ? want : '');
        f = g.progress;
        const left = b.loadLeft(g);
        secs = Number.isFinite(left) && left > 0 ? clockText(left) : '';
      }
      if (tile.state !== state) {
        if (tile.state) tile.el.classList.remove(tile.state);
        tile.el.classList.add(state);
        tile.state = state;
      }
      const pic = state === 'lost' || state === 'over' ? state : state === 'heave' || state === 'marked' ? 'heave' : kind || 'unknown';
      if (tile.pic !== pic) {
        tile.pic = pic;
        tile.ico.innerHTML = { lost: DISMOUNTED, over: OVERBOARD, heave: HEAVE, unknown: UNKNOWN }[pic] ?? SHOT_ICONS[pic];
        tile.el.classList.toggle('unknown', pic === 'unknown');
        if (kind) tile.el.dataset.kind = kind;
        else delete tile.el.dataset.kind;
      }
      const fill = f.toFixed(3);
      if (tile.f !== fill) tile.el.style.setProperty('--f', (tile.f = fill));
      if (tile.t.textContent !== secs) tile.t.textContent = secs;
    }
    const working = b.workingGuns;
    const ready = mine ? b.batteries.reduce((n, side) => n + b.readyGuns(side).length, 0) : b.guns.filter((g) => g.working && g.loaded).length;
    const over = b.guns.filter((g) => g.over).length;
    const label = `${working} of ${b.guns.length} ${ship.plan.mortar ? 'mortar' : ship.bowOnly ? 'guns' : `${b.weight.pounds}-pounders`} working, ${ready} loaded${over ? `, ${over} over the side` : ''}`;
    if (box.getAttribute('aria-label') !== label) box.setAttribute('aria-label', label);
  }

  /** May her captain still order `g` over the side: not gone, nor going already? */
  #heavable(ship, g) {
    return !ship.fort && ship.board.guns.includes(g) && !g.over && !g.heave;
  }

  /**
   * A gun's tile tapped. Her own captain, planning, is asked whether to push
   * her into the sea (`#asking`); one already ordered over he may keep after
   * all, until she sails. Nothing for anyone else.
   */
  #tapGun(g) {
    const ship = this.ship;
    if (!ship || !g || this.orders.can(ship) !== 'edit' || !this.#heavable(ship, g)) return;
    if (ship.orders.heave.includes(g.id)) {
      this.orders.heave(ship, g, false);
      this.#asking(null);
      return;
    }
    this.#asking(this.ask.gun === g ? null : g, ship);
  }

  /** Ask her captain, under her guns, whether gun `g` goes over the side (null: ask nothing). */
  #asking(g, ship = this.ship) {
    this.ask.gun = g;
    this.ask.ship = g ? ship : null;
    this.ask.box.classList.toggle('hidden', !g);
    for (const tile of this.gunTiles) tile.el.classList.toggle('asked', !!g && tile.at === g.side + g.index);
    if (!g) return;
    const where = g.side === 'bow' ? 'bow' : g.side;
    this.ask.q.textContent = `Push this ${where} gun into the sea?`;
  }

  /**
   * Her canvas: how much of it is drawing, and a bar for each mast, all one width, bow to the right as her guns are.
   * Its outline stands as tall as the whole canvas she was built to carry on it, so one bar against another is one
   * sail against another; the filled part is what draws now, so a shot-up sail, or a jury mast's small one, falls
   * short of its outline. A fallen mast's is empty, with a red foot.
   */
  #masts(b) {
    const box = this.values.masts;
    const key = b.masts.map((m) => (m.up ? `${m.jury ? 'j' : ''}${Math.round(m.cloth * 50)}` : 'x')).join() + b.masts.map((m) => m.area).join();
    if (key === this.mastKey) return;
    this.mastKey = key;
    if (box.children.length !== b.masts.length) {
      box.replaceChildren(...b.masts.map(() => {
        const el = document.createElement('span');
        el.className = 'mast';
        el.append(document.createElement('i'));
        return el;
      }));
    }
    const tallest = Math.max(...b.masts.map((m) => m.area));
    b.masts.forEach((m, i) => {
      const el = box.children[i];
      const draws = m.up ? m.cloth * driveOf(m) : 0;
      el.classList.toggle('down', !m.up);
      el.classList.toggle('torn', m.up && m.cloth < 0.5);
      style(el, 'height', pct(m.area / tallest));
      style(el.firstChild, 'height', pct(draws));
      const title = `${sailName(m)}, ${Math.round(m.area * 100)}% of her canvas: ${m.up ? `${Math.round(draws * 100)}% of it drawing${m.jury ? ', on a jury mast' : ''}` : 'its mast is down'}`;
      if (el.title !== title) el.title = title;
    });
    const sail = Math.round(b.sailFrac * 100);
    this.#set('sail', b.masts.length ? `${sail}%` : 'None', !b.masts.length ? '' : sail < 35 ? 'bad' : sail < 70 ? 'warn' : '');
    box.setAttribute('aria-label', b.masts.length ? `${b.mastsUp} of ${b.masts.length} masts standing; ${sail}% of her canvas drawing` : 'She has no masts');
  }

  /**
   * Every repair under way, a picture each: holes being plugged, pumps and the wheel rebuilt, jury masts stepped, fallen ones cut away (an axe),
   * canvas mended, and her fallen whom the surgeons may yet bring round. A ring round each fills as the
   * work goes on; a badge gives the seconds of work left at the pace of the
   * hands at it, and the picture is dim
   * while nobody is at it or on the way. There's no limit to them: the panel scrolls.
   */
  #repairs(b) {
    const work = [];
    const handsOn = (target) => {
      let at = 0;
      let coming = 0;
      let pace = 0;
      for (const c of b.crew) {
        if (!c.alive || c.task?.target !== target || c.job === 'helm') continue; // (the man waiting to steer isn't mending the wheel)
        if (c.atPost) {
          at++;
          pace += fitness(c);
        } else coming++;
      }
      return { at, coming, left: workLeft(target, pace * ('leak' in target ? b.boon('plug') : 'cloth' in target ? b.boon('rig') : 1)) };
    };
    const holes = b.holes.filter((h) => !h.patched && h.leak > 0).sort((p, q) => p.id - q.id);
    for (const h of holes) {
      const fills = (h.leak * TURN_TIME) / b.plan.hold;
      const what = `${h.y >= 0 ? 'Starboard' : 'Port'} ${partOf(h.x, b.plan)} leak, filling ${Math.max(1, Math.round(fills * 100))}% of her hold a turn`;
      work.push({ key: `h${h.id}`, kind: 'hole', what, look: LEAK_STEPS.filter((k) => fills >= k).length, done: 'plugged', frac: 1 - h.leak / Math.max(h.start, 1e-6), ...handsOn(h) });
    }
    for (const p of b.pumps) {
      if (!p.working) work.push({ key: `p${p.id}`, kind: 'pump', what: pumpName(b, p), done: 'rebuilt', frac: p.repair, ...handsOn(p) });
    }
    for (const f of b.furnaces) if (!f.working) work.push({ key: `furnace${f.id}`, kind: 'furnace', what: 'Shot furnace', done: 'rebuilt', frac: f.repair, ...handsOn(f) });
    if (b.plan.wheel && !b.helm.working) work.push({ key: 'helm', kind: 'helm', what: 'Helm', done: 'mended', frac: b.helm.repair, ...handsOn(b.helm) });
    for (const m of b.masts) {
      if (!m.up && !m.jury && !b.laidUp) work.push({ key: `j${m.id}`, kind: 'jury', what: `Jury ${(m.name ?? 'mast').toLowerCase()}`, done: 'stepped', frac: m.raising, ...handsOn(m) });
      else if (!m.up && !m.cut) work.push({ key: `w${m.id}`, kind: 'wreck', what: `${m.name ?? 'Mast'} over the side`, done: 'cut away', frac: m.cutting, ...handsOn(m) });
      if (m.up && m.cloth < 0.995) work.push({ key: `s${m.id}`, kind: 'sail', what: sailName(m), done: 'mended', frac: m.cloth, ...handsOn(m) });
    }
    // Her deck burnt, through or only scorched: one tile for the lot, or a small ship's panel would be nothing else.
    const F = b.blaze;
    const worn = F?.worn ?? [];
    if (worn.length) {
      const menders = b.crew.filter((c) => c.alive && c.task?.target?.isDeck);
      const at = menders.filter((c) => c.atPost);
      const pace = at.reduce((k, c) => k + fitness(c), 0);
      const part = worn.reduce((k, c) => k + c.mend, 0);
      const rest = worn.reduce((k, c) => k + c.char, 0);
      work.push({ key: 'deck', kind: 'deck', what: `Burnt deck, ${Math.max(1, Math.round((worn.length / F.timber) * 100))}%`, done: 'relaid', frac: part / (part + rest), at: at.length, coming: menders.length - at.length, left: pace ? (rest * FIRE.mend) / pace : Infinity });
    }
    for (const d of b.onDeck()) {
      if (d.alive || d.gone || d.crossing || d.prisoner || d.raft || (d.care?.drag ?? b.pastSaving(d))) continue;
      work.push({ key: `d${d.team}${d.id}.${d.falls}`, kind: 'fallen', man: d, what: `${d.name ?? 'A hand'}, fallen`, done: 'brought round', frac: (d.care?.t ?? 0) / SURGEON.reviveTime, ...handsOn(d) });
    }

    const list = this.values.repairs;
    const keep = new Set(work.map((w) => w.key));
    for (const [key, row] of this.rows) {
      if (keep.has(key)) continue;
      row.el.remove();
      this.rows.delete(key);
    }
    work.forEach((w, i) => {
      let row = this.rows.get(w.key);
      if (!row) row = this.#tile(w);
      if (list.children[i] !== row.el) list.insertBefore(row.el, list.children[i] ?? null);
      const frac = Math.max(0, Math.min(1, w.frac));
      const f = frac.toFixed(3);
      if (row.f !== f) {
        row.f = f;
        row.el.style.setProperty('--f', f);
      }
      if (w.kind === 'hole' && row.look !== w.look) {
        row.look = w.look;
        row.ico.innerHTML = LEAKS[w.look];
      }
      const n = Number.isFinite(w.left) ? clockText(w.left) : '';
      if (row.n.textContent !== n) row.n.textContent = n;
      const waiting = !w.at && !w.coming;
      row.el.classList.toggle('waiting', waiting);
      const hands = w.at ? `${handsText(w.at)} at work, ${clockText(w.left)} to go` : w.coming ? 'hands on their way' : w.kind === 'fallen' ? 'waiting for a surgeon' : 'waiting for hands';
      const label = `${w.what}: ${Math.round(frac * 100)}% ${w.done}, ${hands}`;
      if (row.label !== label) {
        row.label = label;
        row.el.title = label;
        row.el.setAttribute('aria-label', label);
      }
    });
  }

  /** A repair's picture in its ring, with a badge for the seconds of work left. */
  #tile(w) {
    const el = document.createElement('span');
    el.className = `dr-tile ${w.kind}`;
    el.setAttribute('role', 'listitem');
    el.style.setProperty('--ring', REPAIR[w.kind].ring);
    const ring = document.createElement('span');
    ring.className = 'dr-ring';
    ring.setAttribute('aria-hidden', 'true');
    let ico = null;
    if (w.man) {
      const img = document.createElement('img');
      img.className = 'dr-man';
      img.alt = '';
      img.src = portrait(w.man);
      ring.append(img);
    } else {
      ico = document.createElement('span');
      ico.className = 'dr-ico';
      ico.innerHTML = REPAIR[w.kind].icon;
      ring.append(ico);
    }
    const n = document.createElement('b');
    n.className = 'dr-n';
    n.setAttribute('aria-hidden', 'true');
    el.append(ring, n);
    const row = { el, n, ico, f: null, label: '' };
    this.rows.set(w.key, row);
    return row;
  }

  // ------------------------------------------------------------ crew orders

  /** Show the crew orders in place of her condition, or go back. */
  #openOrders(on) {
    if (this.sub === on) return;
    if (on) this.#openFleet(false);
    else {
      this.#layDuty(false);
      this.#foldAll();
    }
    this.sub = on;
    this.main.classList.toggle('hidden', on || this.fleetOpen);
    this.ordersBox.classList.toggle('hidden', !on);
    if (on && this.ship) this.#duties(this.ship.board, this.orders.can(this.ship) === 'edit', true);
  }

  /**
   * A row for each duty: its place, icon and name, the hands at it now,
   * buttons to move it up or down, and a grip to drag it by. A tap on its name lists the men at it
   * under it (and another tap folds the list away). Above them, rows for the
   * hands at the grapples and going across, which stand outside the order.
   */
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
    for (const duty of [...EXTRA, ...DUTIES]) {
      const label = DUTY_NAMES[duty];
      const extra = EXTRA.includes(duty);
      const li = document.createElement('li');
      li.className = 'do-row';
      const num = document.createElement('span');
      num.className = 'do-num';
      const ico = document.createElement('span');
      ico.className = 'do-ico';
      ico.innerHTML = DUTY_ICONS[duty];
      ico.setAttribute('aria-hidden', 'true');
      const text = document.createElement('button');
      text.type = 'button';
      text.className = 'do-text';
      text.setAttribute('aria-expanded', 'false');
      text.title = 'Show the hands at it';
      const name = document.createElement('span');
      name.className = 'do-name';
      name.textContent = label;
      const hands = document.createElement('span');
      hands.className = 'do-hands';
      text.append(name, hands);
      const up = button(`Move ${label.toLowerCase()} up`, '▲', () => this.#move(duty, -1));
      const down = button(`Move ${label.toLowerCase()} down`, '▼', () => this.#move(duty, 1));
      const grip = document.createElement('button');
      grip.type = 'button';
      grip.className = 'do-grip';
      grip.title = 'Hold and drag to a new place';
      grip.setAttribute('aria-label', `Drag ${label.toLowerCase()} to a new place`);
      grip.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 2.5H11M1 6H11M1 9.5H11" stroke="currentColor" stroke-width="1.8"/></svg>';
      this.#gripInput(grip, duty);
      const men = document.createElement('ul');
      men.className = 'do-men hidden';
      if (extra) {
        li.classList.add('extra', 'hidden');
        up.hidden = down.hidden = grip.hidden = true;
      }
      li.append(num, ico, text, up, down, grip, men);
      this.list.append(li);
      const row = { li, num, hands, up, down, grip, text, men, count: null, menKey: null };
      text.addEventListener('click', () => this.#unfold(duty, row));
      this.duties.set(duty, row);
    }
  }

  /** Fold away every list of men left open under the duties. */
  #foldAll() {
    for (const duty of [...this.opened]) this.#unfold(duty, this.duties.get(duty));
  }

  /** Show or hide the arrows that turn the panel to the next ship: hidden with only one to show. */
  setSteps(on) {
    for (const el of this.steps) el.hidden = !on;
  }

  /** Show the men at a duty under its row, or fold them away. */
  #unfold(duty, row) {
    const open = !this.opened.has(duty);
    if (open) this.opened.add(duty);
    else this.opened.delete(duty);
    row.text.setAttribute('aria-expanded', String(open));
    row.text.title = open ? 'Hide the hands at it' : 'Show the hands at it';
    row.li.classList.toggle('open', open);
    row.men.classList.toggle('hidden', !open);
    row.menKey = null;
    if (open && this.ship) this.#men(row, crewByDuty(this.ship)[duty] ?? []);
  }

  /**
   * The men at a duty, a line each: his picture, his name, how many legs he
   * still stands on, how fast he moves and works and how hard he'd fight
   * hand to hand now (his wounds, and on his own deck his captain's
   * presence), the men he has brought round as a surgeon, the enemies he has brought down and the battles he has been in.
   */
  #men(row, men) {
    const facts = men.map((c) => {
      const deck = c.aboard ? null : c.home;
      return { c, legs: legsOf(c), speed: times(fitness(c)), fight: times(fightStrength(c, deck, false)), revived: c.revived ?? 0, kills: c.kills ?? 0 };
    });
    const key = facts.map((f) => `${f.c.team}${f.c.id}:${f.legs}:${f.speed}:${f.fight}:${f.revived}:${f.kills}`).join();
    if (key === row.menKey) return;
    row.menKey = key;
    if (!facts.length) {
      const li = document.createElement('li');
      li.className = 'do-man none';
      li.textContent = 'Nobody at it now';
      row.men.replaceChildren(li);
      return;
    }
    row.men.replaceChildren(...facts.map(({ c, legs, speed, fight, revived, kills }) => {
      const li = document.createElement('li');
      li.className = 'do-man';
      const img = document.createElement('img');
      img.className = 'do-face';
      img.alt = '';
      img.src = portrait(c);
      const who = document.createElement('span');
      who.className = 'do-who';
      const name = document.createElement('span');
      name.className = 'do-man-name';
      name.textContent = c.name ?? `Hand ${c.id}`;
      // What he can do on one line, what he has done on the next.
      const stats = [
        `${legs === 1 ? '1 leg' : `${legs} legs`} · speed ${speed} · fight ${fight}`,
        `${revived} revived · ${kills === 1 ? '1 kill' : `${kills} kills`} · ${c.battles === 1 ? '1 battle' : `${c.battles} battles`}`,
      ].map((words) => {
        const line = document.createElement('span');
        line.className = 'do-stats';
        line.textContent = words;
        return line;
      });
      who.append(name, ...stats);
      li.append(img, who);
      return li;
    }));
  }

  /** Move a duty one place up (-1) or down (+1) the order. */
  #move(duty, by) {
    const b = this.ship?.board;
    if (b) this.#rankDuty(duty, shownDuties(b).indexOf(duty) + by);
  }

  /** Move a duty to the `k`th place among those she lists. Those she has no gear for (oars on a ship without them) keep their own. */
  #rankDuty(duty, k, before) {
    const b = this.ship?.board;
    if (!b) return;
    const shown = shownDuties(b);
    const from = shown.indexOf(duty);
    if (from < 0 || k < 0 || k >= shown.length || k === from) return;
    const list = shown.filter((d) => d !== duty);
    list.splice(k, 0, duty);
    let n = 0;
    this.#give(b.duties.map((d) => (shown.includes(d) ? list[n++] : d)), duty, before);
  }

  /** Dragging a duty by its grip `el`: held and drawn up or down the list, and let go in its new place. The arrow keys move it too. */
  #gripInput(el, duty) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button || this.lift || el.disabled) return;
      e.preventDefault();
      this.#liftDuty(el, duty, e);
    });
    el.addEventListener('pointermove', (e) => {
      if (this.lift?.pointer !== e.pointerId) return;
      this.lift.y = e.clientY;
      this.#carryDuty();
    });
    el.addEventListener('pointerup', (e) => { if (this.lift?.pointer === e.pointerId) this.#layDuty(true); });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      el.addEventListener(type, (e) => { if (this.lift?.pointer === e.pointerId) this.#layDuty(false); });
    }
    el.addEventListener('keydown', (e) => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!by) return;
      e.preventDefault();
      e.stopPropagation();
      this.#move(duty, by);
      el.focus();
    });
  }

  /** Take a duty up: every list of men is folded away, so the rows are all of a height, and hers follows the finger. */
  #liftDuty(el, duty, e) {
    const li = this.duties.get(duty).li;
    const was = li.getBoundingClientRect().top;
    this.#foldAll();
    this.list.scrollTop += li.getBoundingClientRect().top - was; // (the lists folded above her, she stays under the finger)
    const rows = shownDuties(this.ship.board).map((d) => this.duties.get(d));
    const from = rows.findIndex((r) => r.li === li);
    const tops = rows.map((r) => r.li.offsetTop);
    this.lift = {
      duty, li, rows, from, to: from, tops,
      step: rows.length > 1 ? tops[1] - tops[0] : 0,
      pointer: e.pointerId, y: e.clientY, y0: e.clientY, scroll0: this.list.scrollTop, held: 0, part: 0, then: performance.now(),
    };
    el.setPointerCapture(e.pointerId);
    li.classList.add('lifted');
    this.list.classList.add('sorting');
    requestAnimationFrame(() => this.#scrollCarrying());
  }

  /** The duty held follows the finger, and the rows she passes make way for her, each showing the place it would have. */
  #carryDuty() {
    const L = this.lift;
    const last = L.rows.length - 1;
    const off = Math.max(L.tops[0] - L.tops[L.from], Math.min(L.tops[last] - L.tops[L.from], L.y - L.y0 + this.list.scrollTop - L.scroll0));
    L.li.style.transform = `translateY(${off}px)`;
    const to = Math.max(0, Math.min(last, L.from + Math.round(off / (L.step || 1))));
    if (to === L.to) return;
    L.to = to;
    L.rows.forEach((r, i) => {
      const by = i === L.from ? to - i : i > L.from && i <= to ? -1 : i < L.from && i >= to ? 1 : 0;
      r.num.textContent = `${i + by + 1}`;
      if (i !== L.from) r.li.style.transform = by ? `translateY(${by * L.step}px)` : '';
    });
  }

  /** While a duty is held near the top or bottom of the list, the list scrolls that way under her. */
  #scrollCarrying() {
    const L = this.lift;
    if (!L) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - L.then) / 1000);
    L.then = now;
    const box = this.list.getBoundingClientRect();
    const up = Math.min(1, (box.top + SCROLL_EDGE - L.y) / SCROLL_EDGE);
    const down = Math.min(1, (L.y - box.bottom + SCROLL_EDGE) / SCROLL_EDGE);
    const pull = up > 0 ? -up : down > 0 ? down : 0;
    // (Not the moment she's taken up at an edge, for she may be bound the other way: once drawn toward it, or held there.)
    L.held = pull ? L.held + dt : 0;
    if (pull && (L.held > SCROLL_WAIT || (L.y - L.y0) * Math.sign(pull) > 6)) {
      const was = this.list.scrollTop;
      L.part += pull * SCROLL_PACE * dt;
      const whole = Math.trunc(L.part);
      L.part -= whole;
      this.list.scrollTop = was + whole;
      if (this.list.scrollTop !== was) this.#carryDuty();
    }
    requestAnimationFrame(() => this.#scrollCarrying());
  }

  /** Lay the duty held down: in the place she's over (`keep`), or back where she came from. */
  #layDuty(keep) {
    const L = this.lift;
    if (!L) return;
    this.lift = null;
    const at = new Map(L.rows.map((r) => [r, r.li.getBoundingClientRect().top]));
    for (const r of L.rows) r.li.style.transform = '';
    L.li.classList.remove('lifted');
    this.list.classList.remove('sorting');
    const can = this.ship && this.orders.can(this.ship) === 'edit';
    if (keep && can && L.to !== L.from) this.#rankDuty(L.duty, L.to, at);
    else if (this.ship) {
      this.#duties(this.ship.board, can, true);
      this.#slide(at);
    }
  }

  /** Slide each row from where it was seen (`before`, its top by row) to where it now lies. */
  #slide(before) {
    for (const [r, top] of before) {
      const dy = top - r.li.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) continue;
      r.li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
    }
  }

  /** Give the ship a new order of duties and show it, sliding the rows that moved from where they were (`before`). */
  #give(order, moved, before = new Map([...this.duties.values()].map((r) => [r, r.li.getBoundingClientRect().top]))) {
    if (!this.ship || this.orders.can(this.ship) !== 'edit') return;
    this.orders.set(this.ship, order);
    this.#duties(this.ship.board, true, true);
    this.#slide(before);
    if (moved) this.duties.get(moved).li.scrollIntoView({ block: 'nearest' });
    if (moved) this.duties.get(moved).li.animate([{ backgroundColor: 'rgba(255, 207, 90, 0.4)' }, { backgroundColor: 'rgba(255, 255, 255, 0.07)' }], { duration: 600, easing: 'ease-out' });
  }

  /** Put the rows in the ship's order, with the hands at each duty now. */
  #duties(b, editable, force = false) {
    const order = shownDuties(b);
    const own = this.ship ? this.orders.own(this.ship) : true;
    const key = `${order.join()}|${editable}|${own}`;
    if (force || key !== this.orderKey) {
      if (this.lift) this.#layDuty(false); // the order changed under his hand, or he may no longer change it
      this.orderKey = key;
      for (const [d, r] of this.duties) if (!EXTRA.includes(d)) r.li.classList.toggle('hidden', !order.includes(d));
      order.forEach((d, i) => {
        const r = this.duties.get(d);
        const at = EXTRA.length + i;
        if (this.list.children[at] !== r.li) this.list.insertBefore(r.li, this.list.children[at] ?? null);
        r.num.textContent = `${i + 1}`;
        r.up.disabled = !editable || i === 0;
        r.down.disabled = !editable || i === order.length - 1;
        r.grip.disabled = !editable;
      });
      this.ordersBox.classList.toggle('locked', !editable);
      this.resetBtn.disabled = !editable || sameOrder(b.duties, DUTIES);
      this.#set('order-note', editable ? 'Top jobs get hands first' : own ? 'Change them while you plot her course' : 'Her captain\'s orders, to see only');
    }
    // The same men as the hands gauge, so the rows add up to it: each at the duty he's at or on his way to.
    const crew = crewByDuty(this.ship);
    for (const [d, r] of this.duties) {
      const n = crew[d]?.length ?? 0;
      if (this.opened.has(d)) this.#men(r, crew[d] ?? []);
      if (EXTRA.includes(d)) r.li.classList.toggle('hidden', !n);
      if (r.count === n) continue;
      r.count = n;
      r.hands.textContent = handsText(n);
    }
  }

  // ------------------------------------------------------------------ fleets

  /** The buttons beside her name, to leave her to her captain and for the fleets: only for the captain giving her orders. */
  #head(cmd) {
    const r = this.robotBtn;
    r.classList.toggle('hidden', !cmd);
    this.fleetBtn.classList.toggle('hidden', !cmd?.fleets);
    if (!cmd) return;
    const on = !!cmd.robot;
    if (r.getAttribute('aria-pressed') !== String(on)) r.setAttribute('aria-pressed', String(on));
    r.classList.toggle('on', on);
    r.disabled = !!cmd.lock;
    const title = cmd.lock ?? (on ? 'Left to her captain: tap to take her back' : 'Leave her to her captain: he sails and fights her as he sees fit');
    if (r.title !== title) {
      r.title = title;
      r.setAttribute('aria-label', title);
    }
  }

  /** Show the fleets in place of her condition, or go back. */
  #openFleet(on) {
    if (this.fleetOpen === on) return;
    if (on) this.#openOrders(false);
    this.fleetOpen = on;
    this.picked = null;
    this.fleetKey = '';
    this.fleetNote.textContent = '';
    this.main.classList.toggle('hidden', on || this.sub);
    this.fleetBox.classList.toggle('hidden', !on);
    this.fleetBtn.setAttribute('aria-pressed', String(on));
    this.fleetBtn.classList.toggle('on', on);
    if (on && this.ship) this.#fleet();
  }

  /**
   * The fleet card: her side's ships sailing alone in a row at the top, then
   * each fleet: the flagship's place, and the line astern of her. Built afresh
   * only when the fleets change.
   */
  #fleet() {
    const data = this.command.fleets(this.team);
    if (!data) return;
    const key = `${JSON.stringify(data)}|${this.picked}`;
    if (key === this.fleetKey) return;
    this.fleetKey = key;
    const byId = new Map(data.ships.map((s) => [s.id, s]));
    const chip = (id) => {
      const s = byId.get(id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `fl-ship${this.picked === id ? ' picked' : ''}`;
      b.dataset.id = id;
      b.dataset.team = this.team;
      b.innerHTML = `<span class="fl-pic" aria-hidden="true">${SHIP_ICON}</span><span class="fl-name"></span>${s.robot ? `<span class="fl-auto" title="Left to her captain">${WHEEL}</span>` : ''}`;
      b.querySelector('.fl-name').textContent = s.name; // the ships' names: text, never markup
      b.setAttribute('aria-label', `${s.name}${s.robot ? ' (left to her captain)' : ''}: drag her, or tap her and then her place`);
      return b;
    };
    const empty = (text) => {
      const e = document.createElement('span');
      e.className = 'fl-empty';
      e.textContent = text;
      return e;
    };
    const zone = (cls, z, children) => {
      const el = document.createElement('div');
      el.className = `fl-zone ${cls}`;
      el.dataset.zone = z;
      el.append(...children);
      return el;
    };
    const placed = new Set(data.buckets.flatMap((b) => [b.flag, ...b.ships]).filter((id) => id != null));
    const alone = data.ships.filter((s) => !placed.has(s.id)).map((s) => chip(s.id));
    const parts = [zone('fl-pool', 'pool', [this.#label('Sailing alone'), ...(alone.length ? alone : [empty('None')])])];
    data.buckets.forEach((b, i) => {
      const box = document.createElement('div');
      box.className = `fl-bucket${b.formed ? ' formed' : ''}`;
      const name = data.buckets.length > 1 ? `Fleet ${i + 1}` : 'Fleet';
      const flag = b.flag != null ? byId.get(b.flag)?.name : null;
      const state = b.formed ? `in line astern of the ${flag}` : b.flag == null && b.ships.length ? 'needs a flagship' : 'needs two ships';
      box.append(this.#label(`${name}: ${state}`));
      box.append(zone('fl-flag', `f${i}`, [this.#label('⚑ Flagship', 'fl-k'), b.flag != null ? chip(b.flag) : empty('Drop her here')]));
      box.append(zone('fl-line', `b${i}`, [this.#label('Following her', 'fl-k'), ...(b.ships.length ? b.ships.map(chip) : [empty('Drop ships here')])]));
      if (b.flag != null || b.ships.length || i > 0) {
        const d = document.createElement('button');
        d.type = 'button';
        d.className = 'fl-dissolve';
        d.dataset.i = i;
        d.textContent = b.formed ? 'Dissolve the fleet' : b.flag != null || b.ships.length ? 'Clear' : 'Remove';
        box.append(d);
      }
      parts.push(box);
    });
    // Another fleet: a place for one more, below the last.
    const add = document.createElement('button');
    add.type = 'button';
    add.className = `fl-add${data.more ? '' : ' full'}`;
    add.textContent = '+ Add a fleet';
    add.title = data.more ? 'A place for another fleet' : 'Each fleet needs two ships';
    parts.push(add);
    this.fleetBody.replaceChildren(...parts);
  }

  /** A small heading on the fleet card. */
  #label(text, cls = 'fl-h') {
    const el = document.createElement('span');
    el.className = cls;
    el.textContent = text;
    return el;
  }

  /** Put ship `id` in `zone` (see `command.move`), and tell the captain if she can't go there. */
  #place(id, zone) {
    const note = this.command.move(this.team, id, zone);
    this.picked = null;
    this.fleetNote.textContent = note || '';
    this.fleetNote.classList.toggle('warn', !!note);
    this.fleetKey = '';
    this.#fleet();
  }

  /**
   * Dragging a ship on the fleet card to her place (a finger or the mouse), or
   * tapping her and then her place; and the buttons that dissolve a fleet.
   */
  #fleetInput() {
    const body = this.fleetBody;
    const zoneAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('.fl-zone');
    const lit = (z) => {
      for (const el of body.querySelectorAll('.fl-zone.over')) if (el !== z) el.classList.remove('over');
      z?.classList.add('over');
    };
    body.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.fl-ship');
      if (!el || this.drag) return;
      this.drag = { id: Number(el.dataset.id), el, x: e.clientX, y: e.clientY, pid: e.pointerId, ghost: null };
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    body.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.pid) return;
      if (!d.ghost) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
        d.ghost = d.el.cloneNode(true);
        d.ghost.classList.add('fl-ghost');
        const r = d.el.getBoundingClientRect();
        d.dx = d.x - r.left;
        d.dy = d.y - r.top;
        d.el.classList.add('lifted');
        document.body.appendChild(d.ghost);
      }
      e.preventDefault();
      d.ghost.style.transform = `translate(${e.clientX - d.dx}px, ${e.clientY - d.dy}px)`;
      lit(zoneAt(e.clientX, e.clientY));
    });
    const end = (e, cancel) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.pid) return;
      this.drag = null;
      lit(null);
      d.el.classList.remove('lifted');
      if (d.ghost) {
        d.ghost.remove();
        const z = cancel ? null : zoneAt(e.clientX, e.clientY);
        if (z) this.#place(d.id, z.dataset.zone);
        d.moved = true;
      }
      this.dragged = !!d.ghost;
    };
    body.addEventListener('pointerup', (e) => end(e, false));
    body.addEventListener('pointercancel', (e) => end(e, true));
    body.addEventListener('click', (e) => {
      if (this.dragged) {
        this.dragged = false;
        return;
      }
      if (e.target.closest('.fl-add')) {
        const note = this.command.add(this.team);
        this.picked = null;
        this.fleetNote.textContent = note || '';
        this.fleetNote.classList.toggle('warn', !!note);
        this.fleetKey = '';
        this.#fleet();
        return;
      }
      const dissolve = e.target.closest('.fl-dissolve');
      if (dissolve) {
        this.command.dissolve(this.team, Number(dissolve.dataset.i));
        this.picked = null;
        this.fleetNote.textContent = '';
        this.fleetKey = '';
        this.#fleet();
        return;
      }
      const ship = e.target.closest('.fl-ship');
      const z = e.target.closest('.fl-zone');
      if (ship) {
        const id = Number(ship.dataset.id);
        if (this.picked === id) this.picked = null;
        else if (this.picked != null && z) return this.#place(this.picked, z.dataset.zone);
        else this.picked = id;
        this.fleetNote.classList.remove('warn');
        this.fleetNote.textContent = this.picked != null ? 'Now tap her place' : '';
        this.fleetKey = '';
        this.#fleet();
      } else if (z && this.picked != null) {
        this.#place(this.picked, z.dataset.zone);
      }
    });
  }
}
