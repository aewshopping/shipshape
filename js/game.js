// Ties everything together: the battle map's canvas, turn phases and the main loop.

import { TURN_TIME, SIM_STEP, GUNS, AMMO, SIDES, CREW, HOLD, GRAPPLE } from './config.js';
import { Ship } from './ship.js';
import { Combat, ammoRange, bears } from './combat.js';
import { planEnemyMove } from './ai.js';
import { commandToward, commandFromUV, holdSpeedU, poseAt } from './movement.js';
import { Sea } from './sea.js';
import { ShipView } from './shipView.js';
import { drawRaft } from './raftArt.js';
import { RAMPS } from './palette.js';
import { artLevel, snapper } from './pixels.js';
import { ArcDisplay, PlanOverlay, SIDE_COLORS, ENEMY_ARC_COLOR } from './overlay.js';
import { Effects } from './effects.js';
import { CameraRig } from './camera.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { PlanInput } from './input.js';
import { DeckView } from './deckView.js';
import { paintTitle } from './titleArt.js';

/** Watch speeds a turn can play out at, and where the choice is kept between visits. */
const SPEEDS = [0.5, 1, 2];
const SPEED_KEY = 'shipshape.speed';
/** Battle settings chosen before the battle, and where they're kept between visits. */
const SETTINGS_KEY = 'shipshape.settings';
// `computer` names the admiral the computer plays in one-player games; `enemy`, the Black Gannet's second player.
const DEFAULT_SETTINGS = { names: { player: 'Admiral Ashby', enemy: 'Admiral Thorne', computer: 'Admiral Barnacle Bottoms' }, crew: CREW.count };
const NAME_MAX = 24;

/** The battle settings last used, or the defaults. */
function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {}; } catch { /* nothing saved, or spoilt: use the defaults */ }
  const name = (team) => (typeof saved.names?.[team] === 'string' && saved.names[team].trim() ? saved.names[team].trim().slice(0, NAME_MAX) : DEFAULT_SETTINGS.names[team]);
  const crew = Number(saved.crew);
  const ok = Number.isFinite(crew) && crew >= CREW.countMin && crew <= CREW.countMax;
  return { names: { player: name('player'), enemy: name('enemy'), computer: name('computer') }, crew: ok ? Math.round(crew) : DEFAULT_SETTINGS.crew };
}
/** The watch speed last chosen, or normal speed (where the browser keeps nothing, as in a sandboxed frame). */
function loadSpeed() {
  let saved = NaN;
  try { saved = Number(localStorage.getItem(SPEED_KEY)); } catch { /* storage refused: normal speed */ }
  return SPEEDS.includes(saved) ? saved : 1;
}
/** Frames a second while nothing on the map is moving (planning, between turns): the sea barely stirs, and it saves the battery. */
const IDLE_FPS = 30;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.pixelRatio = this.maxPixelRatio;
    this.perf = { time: 0, frames: 0, cooldown: 3 };
    this.idle = 0; // seconds since the map was last drawn, while it's idle
    this.rig = new CameraRig();
    this.sea = new Sea();

    this.ui = new UI();
    this.deck = new DeckView();
    this.audio = new Audio();
    this.effects = new Effects();
    this.combat = new Combat();
    // A planning overlay for each ship: in two-player games each captain plots his own.
    this.overlays = { player: new PlanOverlay('player'), enemy: new PlanOverlay('enemy') };
    for (const o of Object.values(this.overlays)) o.visible = false;

    this.ships = [];
    this.views = [];
    this.arcs = [];
    this.phase = 'title';
    this.mode = 'one';        // 'one': you against the computer; 'two': two captains taking turns on one screen
    this.planner = null;      // the ship whose orders are being given
    this.curtain = false;     // two players: the handover screen is up
    this.score = { player: 0, enemy: 0 }; // two players: battles won this session
    this.settings = loadSettings();
    this.speed = loadSpeed();
    this.turn = 1;
    this.simTime = 0;
    this.acc = 0;
    this.time = 0;
    this.goGuard = 0;
    this.pendingDamage = new Map();

    this.input = new PlanInput(canvas, {
      enabled: () => this.phase === 'planning' && !this.curtain,
      pick: (x, y) => this.#pick(x, y),
      grab: (x, y, world) => this.#grab(x, y, world),
      hover: (x, y) => {
        const g = this.#grab(x, y, null);
        return g && g.kind !== 'sea';
      },
      onStart: (kind) => {
        this.overlay.dragging = 'ghost';
        this.plotFrom = { ...this.planner.command }; // to put back if the plot turns into a pinch
      },
      onDrag: (kind, p) => this.#dragTo(p),
      onEnd: () => { this.overlay.dragging = null; },
      onCancel: () => {
        if (!this.plotFrom || this.phase !== 'planning') return;
        this.planner.command = this.plotFrom;
        this.#refreshPlan();
      },
      // Looking about: any time there's a battle on the map and no handover screen up.
      canLook: () => this.phase !== 'title' && !this.curtain,
      onPan: (dx, dy) => this.rig.panBy(dx, dy),
      onZoom: (f, x, y) => this.rig.zoomAt(f, x, y),
      onLookEnd: () => {
        this.ui.setViewName('Look about');
        this.idle = Infinity;
        // The drag ring keeps a size a finger can find at the new scale.
        if (this.phase === 'planning' && !this.curtain) this.#refreshPlan();
      },
    });

    this.ui.onGo(() => this.#onGo());
    this.ui.onRestart(() => this.restart());
    this.ui.onCard((team) => {
      this.deck.toggle(team);
      this.#refit();
    });
    this.deck.onClose = () => this.#refit();
    // Crew orders are the captain's to give for his own ship while he plans
    // her move. Against the computer he may look at them at any time; in a
    // two-player game only while he plans, so neither captain sees the other's.
    this.deck.orders = {
      can: (ship) => {
        if (!ship.alive || this.curtain) return null;
        if (this.phase === 'planning') return ship === this.planner ? 'edit' : null;
        return this.mode === 'one' && ship === this.player ? 'view' : null;
      },
      set: (ship, duties) => {
        if (this.phase !== 'planning' || this.curtain || ship !== this.planner) return;
        ship.board.duties = [...duties];
      },
    };
    this.ui.onFire(() => this.toggleFire());
    this.ui.onGrapple(() => this.toggleOrder('grapple'));
    this.ui.onBoard(() => this.toggleOrder('board'));
    this.ui.onAmmo((side) => this.toggleAmmo(side));
    this.ui.onView(() => {
      const v = this.rig.cycleView();
      this.ui.setViewName(v.name);
      this.idle = Infinity;
      if (this.phase !== 'title') this.#frameCamera(false);
      if (this.phase === 'planning') this.#refreshPlan();
    });
    this.ui.onSound(() => {
      this.audio.unlock();
      this.audio.setEnabled(!this.audio.enabled);
      this.ui.setSound(this.audio.enabled);
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if ((e.key === 'Enter' || e.key === ' ') && this.curtain) {
        e.preventDefault();
        this.#ready();
      } else if (this.curtain) {
        // The handover screen is up: nothing else until the next captain takes the helm.
      } else if ((e.key === 'Enter' || e.key === ' ') && this.phase === 'planning') {
        e.preventDefault();
        this.endPlanning();
      } else if ((e.key === 'Enter' || e.key === ' ') && (this.phase === 'review' || this.phase === 'ending')) {
        e.preventDefault();
        this.#onGo();
      } else if (e.key === 't' || e.key === 'T') {
        this.#cycleSpeed();
      } else if ((e.key === 'r' || e.key === 'R') && this.phase !== 'title') {
        this.ui.restartBtn.click();
      } else if (e.key === 'v' || e.key === 'V') {
        this.ui.viewBtn.click();
      } else if ('qQeEfF'.includes(e.key)) {
        this.toggleFire();
      } else if (e.key === 'g' || e.key === 'G') {
        this.toggleOrder('grapple');
      } else if (e.key === 'b' || e.key === 'B') {
        this.toggleOrder('board');
      } else if (e.key === 'a' || e.key === 'A') {
        this.toggleAmmo('port');
      } else if (e.key === 'd' || e.key === 'D') {
        this.toggleAmmo('starboard');
      } else if ((e.key === 's' || e.key === 'S') && this.phase !== 'title') {
        this.deck.toggle(this.deck.isOpen ? this.deck.team : (this.planner ?? this.player).team);
        this.#refit();
      } else if (e.key === 'Escape') {
        this.deck.close();
      }
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.#setupBattle();
    this.ui.setGo({ enabled: false, label: 'Set Sail' });
    this.ui.setPhase('Ready');
    this.#title();
  }

  /** The start screen: a picture of a fight at sea, and a choice of one player or two. */
  #title() {
    this.ui.showTitle((mode) => this.#muster(mode));
    paintTitle(this.ui.titleCanvas());
  }

  /** What a ship's captain is called: the admiral's name from the battle settings. */
  admiral(ship) {
    return this.settings.names[this.mode === 'one' && ship === this.enemy ? 'computer' : ship.team];
  }

  /** The battle settings screen, between choosing one or two players and the battle. */
  #muster(mode) {
    this.ui.showSettings(
      {
        mode,
        names: this.settings.names,
        crew: this.settings.crew,
        crewRange: { min: CREW.countMin, max: CREW.countMax, step: CREW.countStep },
        nameMax: NAME_MAX,
      },
      ({ names, crew }) => {
        // The Black Gannet's admiral is the second player's, or the computer's in a one-player game.
        const gannet = mode === 'two' ? 'enemy' : 'computer';
        const tidy = (key) => names[key].trim().slice(0, NAME_MAX) || DEFAULT_SETTINGS.names[key];
        const next = { names: { ...this.settings.names, player: tidy('player'), [gannet]: tidy(gannet) }, crew };
        // A fresh pair of admirals starts a fresh score.
        if (next.names.player !== this.settings.names.player || next.names.enemy !== this.settings.names.enemy) this.score = { player: 0, enemy: 0 };
        this.settings = next;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* private browsing: just don't remember them */ }
        this.start(mode);
      },
      () => this.#title(),
    );
  }

  /** The overlay of the ship whose orders are being given. */
  get overlay() {
    return this.overlays[(this.planner ?? this.player)?.team ?? 'player'];
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.round(w * this.pixelRatio);
    this.canvas.height = Math.round(h * this.pixelRatio);
    this.rig.setViewport(w, h);
    this.viewport = { w, h };
    this.idle = Infinity; // draw at once
    if (this.phase === 'planning') this.#frameCamera(false);
    if (this.phase === 'title') paintTitle(this.ui.titleCanvas()); // the start screen's picture, if it's up, to its new size
  }

  // ------------------------------------------------------------------ setup

  #setupBattle() {
    this.ui.clearShipBars();
    this.effects.clear();
    this.combat.reset();
    this.pendingDamage.clear();
    this.rig.resetLook();
    this.ui.setViewName(this.rig.view.name);

    // Start on opposite tacks, a little out of range.
    const a = Math.random() * Math.PI * 2;
    const r = 105;
    const crew = this.settings.crew;
    this.player = new Ship({ name: 'Kestrel', team: 'player', x: -Math.cos(a) * r, y: -Math.sin(a) * r, heading: a + 0.5, crew });
    this.enemy = new Ship({ name: 'Black Gannet', team: 'enemy', x: Math.cos(a) * r, y: Math.sin(a) * r, heading: a + Math.PI + 0.5, crew });
    // Keep the player starting roughly heading "up" the screen for orientation.
    this.player.foe = this.enemy;
    this.enemy.foe = this.player;
    this.ships = [this.player, this.enemy];
    this.views = this.ships.map((s) => new ShipView(s));
    // Each ship's arcs come in two colourings: port and starboard for the captain
    // giving orders, amber for the ship he's up against.
    this.arcs = this.ships.map(() => ({
      own: new ArcDisplay(SIDE_COLORS, { baseOpacity: 0.13 }),
      foe: new ArcDisplay(ENEMY_ARC_COLOR, { baseOpacity: 0.13 }),
    }));
    this.planner = this.player;
    this.enemyAmmo = { ...this.enemy.ammo };
    this.turn = 1;
    this.ui.setTurn(1);
    for (const s of this.ships) {
      this.ui.setWater(s.team, 0, 0);
    }
    for (const o of Object.values(this.overlays)) {
      o.setReveal(false);
      o.visible = false;
      o.dragging = null;
    }
    this.overlays.player.setStart(this.player, this.enemy);
    this.overlays.enemy.setStart(this.enemy, this.player);
    this.#frameCamera(true);
  }

  /** Start a battle: `mode` 'one' (against the computer) or 'two' (two captains, one screen). */
  start(mode = this.mode) {
    this.audio.unlock();
    this.ui.setSound(this.audio.enabled);
    this.ui.hideOverlay();
    document.body.classList.remove('title', 'watching');
    if (mode !== this.mode) this.score = { player: 0, enemy: 0 };
    this.mode = mode;
    this.ui.setMode(mode);
    this.#setupBattle(); // with the crews the settings call for
    this.beginPlanning();
  }

  /** Abandon this battle, whatever is happening, and go back to the start screen to choose one player or two. */
  restart() {
    if (this.phase === 'title') return;
    this.input.cancel();
    this.deck.close();
    this.#menu();
  }

  /** Back to the start screen, to choose one player or two. */
  #menu() {
    this.curtain = false;
    this.ui.hideHandover();
    this.#setupBattle();
    this.phase = 'title';
    this.ui.setActiveCard(null);
    this.ui.setStage(null);
    document.body.classList.remove('watching');
    this.#title();
  }

  /**
   * The big button: Set Sail while planning; while a turn plays out, the watch
   * speed; once two captains have looked over the damage, on to the next turn;
   * with the battle decided and the carnage looked over, the battle report.
   */
  #onGo() {
    if (this.phase === 'planning') this.endPlanning();
    else if (this.phase === 'executing' && this.time > this.goGuard) this.#cycleSpeed();
    else if (this.phase === 'review' && this.time > this.goGuard) {
      this.turn++;
      this.beginPlanning();
    } else if (this.phase === 'ending' && this.time > this.goGuard) {
      this.#finish();
    }
  }

  /** Half, normal or double speed for watching the turns play out. */
  #cycleSpeed() {
    this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length];
    try { localStorage.setItem(SPEED_KEY, String(this.speed)); } catch { /* private browsing: just don't remember it */ }
  }

  #speedLabel() {
    return `Speed ${this.speed === 0.5 ? '½' : this.speed}×`;
  }

  // ----------------------------------------------------------------- phases

  beginPlanning() {
    this.phase = 'planning';
    document.body.classList.remove('watching');
    for (const o of Object.values(this.overlays)) {
      o.setReveal(false);
      o.visible = false;
    }
    this.ui.setTurn(this.turn);
    if (this.mode === 'one') {
      // The enemy plans first, in secret, from the same information you have.
      if (this.enemy.alive) {
        this.enemy.command = planEnemyMove(this.enemy, this.player);
        // Before the first move, either shot can be loaded at no cost.
        if (this.turn === 1) for (const side of SIDES) this.enemy.board.rearm(side);
        // Announce a change of shot on either of the enemy's batteries.
        this.#announceAmmo(this.enemy, this.enemyAmmo);
        this.enemyAmmo = { ...this.enemy.ammo };
      }
      this.#startCaptain(this.player);
      return;
    }
    // Two captains, one screen: each gives his orders in turn without seeing the
    // other's. The Kestrel's captain always goes first, so both know whose turn it is.
    // A captain whose ship is lost, with his boarders fighting on aboard the other, has
    // no orders to give: only the other plans.
    this.turnStart = new Map(this.ships.map((s) => [s, this.#snapshot(s)]));
    this.plans = new Map();
    const captains = this.ships.filter((s) => s.alive);
    this.planQueue = captains.slice(1);
    this.#startCaptain(captains[0] ?? this.player);
  }

  /** A ship's shot, guns and crew orders as they stand, so a captain's choices can be hidden and put back. */
  #snapshot(ship) {
    return {
      ammo: { ...ship.ammo },
      guns: ship.board.guns.map((g) => ({ loaded: g.loaded, progress: g.progress })),
      duties: [...ship.board.duties],
    };
  }

  #restore(ship, snap) {
    Object.assign(ship.ammo, snap.ammo);
    ship.board.duties = [...snap.duties];
    ship.board.guns.forEach((g, i) => {
      g.loaded = snap.guns[i].loaded;
      g.progress = snap.guns[i].progress;
    });
  }

  /** Pop-ups over a ship for each battery whose shot has changed since `before`. */
  #announceAmmo(ship, before) {
    const at = this.#project(ship.x, 0, ship.y);
    let line = 0;
    for (const side of SIDES) {
      if (ship.ammo[side] === before[side]) continue;
      const name = side === 'port' ? 'Port' : 'Starboard';
      this.ui.popup(`${name}: ${AMMO[ship.ammo[side]].name.toLowerCase()}!`, at.x, at.y - 50 - 30 * line++, 'sails');
    }
  }

  /** Hand the helm to `ship`'s captain: plot her course and give her orders. */
  #startCaptain(ship) {
    this.planner = ship;
    const two = this.mode === 'two';
    if (!ship.alive) {
      // Her ship is gone, but her boarders still fight aboard the enemy: nothing to
      // plot, only the turn to watch.
      for (const o of Object.values(this.overlays)) o.visible = false;
      this.#frameCamera(true);
      this.ui.setPhase(`${ship.name} lost: boarders fight on`);
      this.ui.setGo({ enabled: true, label: 'Fight On', progress: 0 });
      this.ui.setActiveCard(null);
      this.ui.setStage(two ? 'watch' : null);
      return;
    }
    // Default plan: hold the current speed and keep the same rudder. Orders
    // to fire as she bears stand until her captain cancels them.
    ship.command = commandFromUV(holdSpeedU(ship), ship.command.v ?? 0, ship);
    for (const o of Object.values(this.overlays)) o.visible = false;
    this.overlay.setStart(ship, ship.foe);
    this.#frameCamera(!two);
    this.#refreshPlan();
    this.overlay.visible = true;
    const what = ship.dismasted ? (ship.speed > 0.5 ? 'Sails gone: drifting' : 'Dead in the water!') : 'Plot your course';
    this.ui.setPhase(two ? `${this.admiral(ship)}: ${what.toLowerCase()}` : what);
    this.ui.setGo({ enabled: true, label: two && this.planQueue.length ? 'Hand Over' : 'Set Sail', progress: 0 });
    this.ui.setActiveCard(two ? ship.team : null);
    this.ui.setStage(two ? ship.team : null);
    if (two) {
      this.curtain = true;
      this.ui.showHandover(
        { team: ship.team, admiral: this.admiral(ship), ship: ship.name, other: this.admiral(ship.foe), turn: this.turn, intro: this.turn === 1 && ship === this.player },
        () => this.#ready(),
      );
    }
  }

  /** The captain at the screen has taken the helm: lift the handover screen. */
  #ready() {
    if (!this.curtain) return;
    this.curtain = false;
    this.ui.hideHandover();
    this.#refit();
  }

  endPlanning() {
    if (this.phase !== 'planning' || this.curtain) return;
    this.audio.unlock();
    this.input.cancel();
    const p = this.planner;
    if (this.mode === 'two') {
      // Put his choice of shot and crew orders aside and show her as she was, so
      // the next captain can't read them off her; it's all applied when she sails.
      this.plans.set(p, { ammo: { ...p.ammo }, duties: [...p.board.duties] });
      if (this.planQueue.length) {
        this.#restore(p, this.turnStart.get(p));
        this.#startCaptain(this.planQueue.shift());
        return;
      }
      for (const [ship, plan] of this.plans) {
        const before = this.turnStart.get(ship);
        Object.assign(ship.ammo, plan.ammo);
        ship.board.duties = plan.duties;
        if (this.turn === 1) for (const side of SIDES) if (plan.ammo[side] !== before.ammo[side]) ship.board.rearm(side);
        this.#announceAmmo(ship, before.ammo);
      }
      // Reveal both captains' courses as the ships sail.
      for (const ship of this.ships) {
        const o = this.overlays[ship.team];
        o.setOrders({ port: null, starboard: null });
        o.setReveal(true);
        o.visible = ship.alive;
      }
      document.body.classList.add('watching');
      this.ui.setActiveCard(null);
      this.ui.setStage('watch');
    } else {
      this.overlay.visible = false;
      this.overlay.setOrders({ port: null, starboard: null });
    }
    this.phase = 'executing';
    this.simTime = 0;
    this.acc = 0;
    this.goGuard = this.time + 0.5; // a double tap on Set Sail shouldn't change the speed
    for (const s of this.ships) s.beginTurn();
    this.ui.setPhase('Under sail…');
    this.ui.setGo({ enabled: true, label: this.#speedLabel(), progress: 0, speed: true });
  }

  /**
   * Which side holds `ship` now: her own while she fights, her captor's once
   * she's carried by boarders, nobody's while she goes down or once she has
   * struck with no enemy aboard.
   */
  #holder(ship) {
    if (ship.sinking) return null;
    if (ship.alive) return ship.team;
    return ship.captured && ship.capturedBy ? ship.capturedBy.team : null;
  }

  /**
   * The sides still in the fight: each holding a ship afloat, or with men
   * fighting on aboard one held by the enemy (boarders whose own ship has gone
   * down under them). It's not over until only one side, or none, is left.
   */
  #inTheFight() {
    const sides = new Set();
    for (const ship of this.ships) {
      const held = this.#holder(ship);
      if (held) sides.add(held);
      if (ship.sinking) continue;
      for (const o of this.ships) {
        for (const c of o.board.crew) {
          if (c.alive && !c.prisoner && !c.raft && c.aboard === ship.board && c.team !== held) sides.add(c.team);
        }
      }
    }
    return sides;
  }

  /** The side that won, once the fight is over: the one still holding a ship (null if neither does). */
  #victor() {
    return [...this.#inTheFight()][0] ?? null;
  }

  #endTurn() {
    if (this.#inTheFight().size < 2) {
      // The battle is decided, but the report waits: the ships heave to as at
      // the end of any turn, the loser goes down or hauls down her flag, and the
      // captains can look over the carnage, open either ship's condition and zoom
      // in on her deck, for as long as they like. The big button (Results)
      // brings up the battle report.
      this.phase = 'ending';
      this.goGuard = this.time + 1; // a late tap on the speed button shouldn't skip it
      const fate = (s) => (s.captured ? `Boarders carry the ${s.name}!` : s.struck ? `${s.name} strikes her colours!` : `${s.name} is sinking!`);
      const won = this.#victor();
      this.ui.setPhase(won ? fate(this.ships.find((s) => s.team !== won)) : 'Both ships are lost!');
      this.ui.setGo({ enabled: true, label: 'Results', progress: 0 });
      this.ui.setActiveCard(null);
      this.ui.setStage(this.mode === 'two' ? 'review' : null);
      return;
    }
    if (this.mode === 'two') {
      // Heave to between turns so both captains can look over the damage, open
      // either ship's deck plan and change the view, before the next orders.
      this.phase = 'review';
      this.goGuard = this.time + 0.6; // a late tap on the speed button shouldn't skip it
      this.ui.setStage('review');
      this.ui.setPhase('Look over the damage');
      this.ui.setGo({ enabled: true, label: 'Next Turn', progress: 0 });
      return;
    }
    this.turn++;
    this.beginPlanning();
  }

  /** The battle report: who won, the crews' losses, the score, and what's to be done with a prize. */
  #finish() {
    this.phase = 'over';
    this.ui.setGo({ enabled: false, label: 'Battle over', progress: 1 });
    const p = this.player;
    const e = this.enemy;
    const lines = [
      `${p.name}: ${p.board.crewAlive} of ${p.complement} crew left. ${e.name}: ${e.board.crewAlive}.`,
      `The battle lasted ${this.turn} turn${this.turn === 1 ? '' : 's'}.`,
    ];
    const taken = (s) => s.board.crew.filter((c) => c.alive && c.prisoner).length;
    for (const s of [p, e]) {
      const n = taken(s);
      if (n) lines.push(`${n} of the ${s.name}’s crew taken prisoner.`);
    }
    // The winner is whoever still holds a ship, even if her own went down under her boarders.
    const victor = this.#victor();
    let result;
    if (!victor) {
      result = { title: 'Both Ships Lost', text: 'Neither crew will see port again.', cls: 'draw' };
    } else if (this.mode === 'two') {
      // Name the winner; keep a running score for rematches.
      const [won, lost] = victor === p.team ? [p, e] : [e, p];
      this.score[won.team]++;
      result = {
        title: `${this.admiral(won)} Wins!`,
        text: lost.captured
          ? (won.alive ? `Boarders carry the ${lost.name}: she is ${this.admiral(won)}’s prize.`
            : `The ${won.name} went down, but her boarders carried the ${lost.name}: she is ${this.admiral(won)}’s prize.`)
          : lost.struck ? `Too few hands left to fight her: the ${lost.name} strikes her colours.` : `The ${lost.name} goes to the bottom.`,
        cls: won.team === 'player' ? 'p1' : 'p2',
      };
      lines.push(`Score: ${this.admiral(p)} ${this.score.player}, ${this.admiral(e)} ${this.score.enemy}`);
    } else if (victor === p.team) {
      const foe = this.admiral(e);
      result = {
        title: `Victory, ${this.admiral(p)}!`,
        text: e.captured
          ? (p.alive ? `Your boarders carry the Black Gannet. She is your prize, and ${foe} your prisoner.`
            : `The Kestrel went down under you, but your boarders carried the Black Gannet. She is your prize, and ${foe} your prisoner.`)
          : e.struck ? `The Black Gannet strikes her colours. She is your prize, and ${foe} your prisoner.` : `The Black Gannet slips beneath the waves, and ${foe} with her.`,
        cls: 'win',
      };
    } else {
      const foe = this.admiral(e);
      result = p.captured
        ? { title: 'Taken!', text: e.alive ? `Boarders carry the Kestrel. ${foe} takes her as a prize, and you are a prisoner.`
          : `The Black Gannet went down, but her boarders carried the Kestrel. ${foe} takes her as a prize, and you are a prisoner.`, cls: 'lose' }
        : p.struck
          ? { title: 'Defeat', text: `Too few hands left to fight her: the Kestrel strikes her colours to ${foe}.`, cls: 'lose' }
          : { title: 'Sunk!', text: `The Kestrel is lost, and ${foe} sails home in triumph. Try a sharper course.`, cls: 'lose' };
    }
    result.prize = this.#prize(lines, victor);
    this.ui.showResult({ ...result, lines }, () => this.start(), () => this.#menu());
  }

  /**
   * A ship taken, not sunk: her captor sails her as a prize or scuttles her.
   * A captain playing chooses on the result screen (and, with the ships still
   * lashed together, how many of his hands go aboard her); the computer keeps
   * her, with half its hands aboard.
   */
  #prize(lines, victor) {
    const won = this.ships.find((s) => s.team === victor);
    const lost = this.ships.find((s) => s !== won);
    if (!won || !lost?.struck || lost.sinking) return null;
    const b = this.combat.boarding;
    const canSplit = b.crossable(lost, won);
    const hands = won.board.crew.filter((c) => c.alive && !c.prisoner && !c.raft && !c.captain && (!c.aboard || c.aboard === lost.board)).length;
    const max = Math.max(1, won.alive ? hands - 1 : hands);
    if (this.mode === 'one' && won === this.enemy) {
      b.setPrizeCrew(lost, won, Math.ceil(hands / 2));
      lines.push(`${this.admiral(won)} keeps the ${lost.name} as a prize.`);
      return null;
    }
    return {
      name: lost.name,
      canSplit,
      aboard: b.prizeCrew(lost, won),
      max,
      sail: (n) => b.setPrizeCrew(lost, won, n),
      scuttle: () => b.scuttle(lost, won, this.combat.events),
    };
  }

  // --------------------------------------------------------------- planning

  /** The point on the sea under a screen point. */
  #pick(cx, cy) {
    return this.rig.toWorld(cx, cy);
  }

  /** A point on the sea (`h` units above it) on the screen. */
  #project(x, h, y) {
    const p = this.rig.toScreen(x, y);
    p.y -= h * 0.5 * this.rig.scale;
    p.visible = p.x > -50 && p.x < this.viewport.w + 50 && p.y > -50 && p.y < this.viewport.h + 50;
    return p;
  }

  /** What is under the pointer: the ghost or open sea. */
  #grab(px, py, world) {
    const wpp = this.rig.worldPerPixel();
    const e = this.overlay.endPose;
    if (e) {
      const c = this.#project(e.x, 0, e.y);
      if (Math.hypot(px - c.x, py - c.y) <= this.overlay.handleRadius / wpp + 16) {
        return { kind: 'ghost', offset: world ? { x: e.x - world.x, y: e.y - world.y } : null };
      }
    }
    return { kind: 'sea' };
  }

  #dragTo(p) {
    this.planner.command = commandToward(this.planner, p.x, p.y);
    this.#refreshPlan();
  }

  /** Give or cancel the order to fire as she bears: one order, for both batteries. */
  toggleFire() {
    if (this.phase !== 'planning' || this.curtain) return;
    const p = this.planner;
    const on = !(p.orders.port || p.orders.starboard);
    if (on && (!p.alive || !p.board.workingGuns)) return;
    p.orders.port = on;
    p.orders.starboard = on;
    this.#refreshPlan();
  }

  /** Turn a standing order (grapple, or board rather than defend) on or off. */
  toggleOrder(key) {
    if (this.phase !== 'planning' || this.curtain || !this.planner.alive) return;
    this.planner.orders[key] = !this.planner.orders[key];
  }

  /**
   * Switch one battery to the next kind of shot: round, chain, grape. If those guns are
   * already loaded with the other shot they must be drawn and reloaded;
   * the other battery is not affected. Before the first move it's free.
   */
  toggleAmmo(side) {
    if (this.phase !== 'planning' || this.curtain || !this.planner.alive) return;
    const p = this.planner;
    const order = ['round', 'chain', 'grape'];
    p.ammo[side] = order[(order.indexOf(p.ammo[side]) + 1) % order.length];
    if (this.turn === 1) p.board.rearm(side);
    this.#refreshPlan();
  }

  /**
   * When an ordered side would first bear if the enemy simply held its
   * course. It's only a guess: the enemy may well do something else, and the
   * guns fire whenever the enemy really does come into the arc.
   */
  #predictBearing(side) {
    const p = this.planner;
    const e = p.foe;
    if (!p.orders[side] || !e.alive) return null;
    const ready = p.readyAt(side);
    const guess = commandFromUV(holdSpeedU(e), 0, e);
    for (let i = 0; i <= 60; i++) {
      const t = (i / 60) * TURN_TIME;
      if (t < ready) continue;
      if (bears(poseAt(p.pose, p.command, t), side, poseAt(e.pose, guess, t), p.ammo[side])) return t;
    }
    return null;
  }

  #refreshPlan() {
    const p = this.planner;
    const reload = {};
    const bearing = { port: this.#predictBearing('port'), starboard: this.#predictBearing('starboard') };
    // Show what the guns will look like at the end of the move.
    for (const side of SIDES) {
      const t = bearing[side];
      if (t != null) reload[side] = Math.max(0, (TURN_TIME - t) / GUNS.reload);
      else {
        const left = p.readyIn(side) - TURN_TIME;
        reload[side] = left <= 0 ? 1 : Math.max(0, 1 - left / GUNS.reload);
      }
    }
    this.overlay.setPlan(p.pose, p.command, {
      worldPerPx: this.rig.worldPerPixel(),
      reload,
      range: this.#ranges(p),
    });
    this.overlay.setOrders(bearing);
  }

  /** Keep the Fire, shot and boarding buttons in step with the ship and her guns. */
  #updateGunUI() {
    const p = this.planner ?? this.player;
    const planning = this.phase === 'planning';
    const b = p.board;
    const orders = planning ? p.orders : p.activeOrders;
    const armed = !!(orders.port || orders.starboard) && p.alive;
    this.ui.setFire({ armed, enabled: planning && p.alive && b.workingGuns > 0 });
    // On each side's shot button: how many of her guns are loaded and manned, or
    // while none are, the seconds until the next is, with a ring that fills to it.
    for (const side of SIDES) {
      const fighting = p.alive && this.phase !== 'ending' && this.phase !== 'over';
      const ready = fighting ? b.readyCount(side) : 0;
      const wait = fighting ? b.readyIn(side) : Infinity;
      const count = !b.sideGuns(side).length ? '✕' : ready ? String(ready) : Number.isFinite(wait) ? `${Math.ceil(wait)}s` : '–';
      this.ui.setAmmo(side, {
        name: AMMO[p.ammo[side]].name,
        kind: p.ammo[side],
        warn: b.sideGuns(side).some((g) => g.loaded && g.loaded !== p.ammo[side]),
        enabled: planning && p.alive,
        reload: ready ? 1 : Number.isFinite(wait) ? 1 - wait / GUNS.reload : 0,
        count,
        ready: ready > 0,
      });
    }
    this.ui.setBoarding({ grapple: !!orders.grapple, board: !!orders.board, enabled: planning && p.alive });
  }

  /** Drawn range of each battery, which depends on the shot chosen for it. */
  #ranges(ship) {
    return { port: ammoRange(ship.ammo.port), starboard: ammoRange(ship.ammo.starboard) };
  }

  /** Re-frame the battle after the panel opens or closes (and rescale the plan's handles). */
  #refit() {
    if (this.phase === 'title') return;
    this.#frameCamera(false);
    if (this.phase === 'planning') requestAnimationFrame(() => this.#refreshPlan());
  }

  #frameCamera(immediate) {
    const p = this.planner ?? this.player;
    const e = p.foe;
    const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    const add = (x, y, r) => {
      box.minX = Math.min(box.minX, x - r);
      box.maxX = Math.max(box.maxX, x + r);
      box.minY = Math.min(box.minY, y - r);
      box.maxY = Math.max(box.maxY, y + r);
    };
    add(p.x, p.y, 34);
    add(e.x, e.y, 40);
    if (this.phase === 'planning' || this.phase === 'title') {
      // Everywhere the player could plot a move to.
      for (const fan of [this.overlay.fan, this.overlay.enemyFan]) {
        for (let i = 0; i < fan.points.length; i += 3) add(fan.points[i].x, fan.points[i].y, 24);
      }
    } else {
      // Look ahead along both ships' courses so the camera leads the action.
      for (const s of this.ships) {
        const f = s.forward;
        add(s.x + f.x * s.speed * 1.5, s.y + f.y * s.speed * 1.5, 40);
      }
    }
    const small = this.viewport.w < 560;
    // Keep the ships clear of the ship's-condition panel when it's open:
    // beside it on a wide screen, below it on a phone.
    const panel = this.deck.isOpen ? this.deck.panel.getBoundingClientRect() : null;
    // Pulled in with the glass: on the ship being given orders (and where she's
    // bound, unless right in on her deck), or the viewer's ship as the turn plays out.
    // Two captains watching together share the middle of the fight.
    let focus = null;
    if (this.phase === 'planning' && p.alive && this.overlay.endPose) {
      const end = this.overlay.endPose;
      const k = this.rig.view.zoom > 3 ? 0.15 : 0.5;
      focus = { x: p.x + (end.x - p.x) * k, y: p.y + (end.y - p.y) * k };
    } else if (this.mode === 'one' || !e.alive || !p.alive) {
      // The viewer's ship; once she's lost, the ship still fighting.
      const mine = this.player.alive && !this.views[0]?.gone ? this.player
        : this.ships.find((s) => s.alive) ?? this.enemy;
      focus = { x: mine.x, y: mine.y };
    } else {
      focus = { x: (p.x + e.x) / 2, y: (p.y + e.y) / 2 };
    }
    this.rig.frame(box, {
      immediate,
      focus,
      padTop: panel && small ? panel.bottom + 10 : small ? 130 : 90,
      padBottom: 240,
      padSide: 10,
      padLeft: panel && !small ? panel.right + 10 : 10,
    });
  }

  // ------------------------------------------------------------- simulation

  #simulate(dt) {
    this.acc += dt;
    let steps = 0;
    while (this.acc >= SIM_STEP && steps < 16) {
      this.acc -= SIM_STEP;
      steps++;
      if (this.phase === 'executing' && this.simTime >= TURN_TIME - 1e-6) break;
      for (const s of this.ships) s.step(SIM_STEP);
      this.combat.update(SIM_STEP, this.ships);
      this.simTime += SIM_STEP;
      this.#handleEvents(this.combat.takeEvents());
      // The din of men fighting hand to hand, steel on steel, for as long as they fight.
      if (this.combat.boarding.fights.length && this.#throttle('fray', 0.5)) {
        this.audio.clash(Math.min(0.4, 0.12 + 0.04 * this.combat.boarding.fights.length));
      }
    }
    if (steps >= 16) this.acc = 0; // tab was in the background; don't spiral
  }

  /** True at most once every `gap` seconds for each key: keeps a hail of grape from deafening. */
  #throttle(key, gap) {
    this.lastSound ??= {};
    if (this.time - (this.lastSound[key] ?? -Infinity) < gap) return false;
    this.lastSound[key] = this.time;
    return true;
  }

  /** Damage is gathered for a moment so a whole broadside shows as one set of pop-ups. */
  #pending(ship) {
    let pd = this.pendingDamage.get(ship.id);
    if (!pd) {
      pd = { ship, hits: 0, holes: 0, killed: 0, shot: 0, cut: 0, guns: 0, pumps: 0, torn: 0, masts: [], raked: false, rammed: false, captain: false, helm: false, timer: 0.35 };
      this.pendingDamage.set(ship.id, pd);
    }
    return pd;
  }

  #note(e) {
    const pd = this.#pending(e.ship);
    pd.hits++;
    if (e.leak > 0.3) pd.holes++;
    pd.killed += e.killed ?? 0;
    pd.guns += e.gunsLost ?? 0;
    pd.pumps += e.pumpsLost ?? 0;
    pd.torn += e.torn ?? 0;
    if (e.mastsDown) pd.masts.push(...e.mastsDown);
    return pd;
  }

  #flushPopups(dt) {
    for (const [id, pd] of this.pendingDamage) {
      pd.timer -= dt;
      if (pd.timer > 0) continue;
      this.pendingDamage.delete(id);
      const p = this.#project(pd.ship.x, 0, pd.ship.y);
      const who = pd.ship.team === 'player' ? 'on-player' : 'on-enemy';
      const lines = [];
      const head = pd.rammed ? 'Rammed!' : pd.raked ? 'Raked!' : pd.holes ? 'Holed!' : pd.grape ? 'Grapeshot!' : '';
      const dead = pd.killed ? `${pd.killed} killed` : '';
      if (head || dead) lines.push([[head, dead].filter(Boolean).join(' '), pd.rammed || pd.raked ? 'raked' : who]);
      if (pd.captain) lines.push(['Captain killed!', 'raked']);
      if (pd.helm) lines.push(['Helm unmanned!', 'raked']);
      if (pd.guns) lines.push([pd.guns === 1 ? 'Gun dismounted' : `${pd.guns} guns dismounted`, who]);
      if (pd.pumps) lines.push([pd.pumps === 1 ? 'Pump wrecked!' : 'Both pumps wrecked!', 'raked']);
      if (pd.shot) lines.push([`Musket fire: ${pd.shot} killed`, who]);
      if (pd.cut) lines.push([`Hand to hand: ${pd.cut} killed`, who]);
      for (const m of pd.masts) lines.push([`${m} down!`, 'raked']);
      if (!pd.masts.length && pd.torn >= 0.01) lines.push([`Sails −${Math.round(pd.torn * 100)}%`, 'sails']);
      if (!lines.length && pd.hits) lines.push([pd.grape ? 'Grapeshot: no one hurt' : 'Hit', who]);
      lines.forEach(([text, cls], k) => this.ui.popup(text, p.x, p.y - 20 + k * 32, cls));
    }
  }

  #handleEvents(events) {
    const listener = this.rig.target;
    for (const e of events) {
      const view = e.ship ? this.views[this.ships.indexOf(e.ship)] : null;
      switch (e.type) {
        case 'broadside':
          view?.recoil(e.side);
          if (!e.onTarget && (e.ship === this.player || this.mode === 'two')) {
            const p = this.#project(e.ship.x, 0, e.ship.y);
            this.ui.popup('Out of arc!', p.x, p.y - 50, 'sails');
          }
          break;
        case 'shot': {
          this.effects.muzzle(e);
          const d = Math.hypot(e.x - listener.x, e.y - listener.y);
          this.audio.boom(0.8, d);
          this.rig.shake(e.ship === this.player ? 0.5 : 0.3);
          break;
        }
        case 'splash':
          this.effects.splash(e.x, e.y, e.small);
          if (!e.small || this.#throttle('splash', 0.08)) this.audio.splash(e.small ? 0.25 : 0.5);
          break;
        case 'hit': {
          if (e.ammo === 'grape') {
            // A storm of small balls: lighter effects, and not a crack for every one.
            this.effects.hit(e, true);
            if (this.#throttle('grape', 0.07)) this.audio.crack(0.35);
            if (this.#throttle('grapeShake', 0.3)) this.rig.shake(e.ship === this.player ? 1.2 : 0.5);
            this.#note(e).grape = true;
            break;
          }
          this.effects.hit(e);
          view?.hit();
          this.audio.crack(e.face === 'stern' ? 1 : 0.8);
          this.rig.shake(e.ship === this.player ? 2.2 : 1.0);
          const pd = this.#note(e);
          if (e.face === 'stern' && !e.scrape) pd.raked = true;
          break;
        }
        case 'sailHit': {
          this.effects.sailHit(e);
          this.audio.rip();
          this.#note(e);
          if (e.mastsDown.length) {
            this.audio.crunch();
            this.rig.shake(e.ship === this.player ? 2.5 : 1.2);
          }
          break;
        }
        case 'ram': {
          this.effects.ram(e);
          view?.hit();
          this.views[this.ships.indexOf(e.by)]?.hit();
          this.audio.crunch();
          this.rig.shake(4);
          this.#note(e).rammed = true;
          break;
        }
        case 'sunk': {
          this.effects.sunk(e.ship.x, e.ship.y);
          this.audio.boom(1.2, 0);
          this.audio.bell();
          this.rig.shake(4);
          const p = this.#project(e.ship.x, 30, e.ship.y);
          setTimeout(() => this.ui.popup(e.scuttled ? 'Scuttled!' : 'Sunk!', p.x, p.y - 40, 'big'), 350);
          break;
        }
        case 'musket': {
          this.effects.musket(e);
          this.audio.musket(Math.hypot(e.x - listener.x, e.y - listener.y));
          if (e.killed) this.#pending(e.ship).shot += e.killed;
          break;
        }
        case 'captain':
          this.#pending(e.ship).captain = true;
          break;
        case 'helm':
          this.#pending(e.ship).helm = true;
          break;
        case 'struck': {
          this.audio.bell();
          const p = this.#project(e.ship.x, 30, e.ship.y);
          this.ui.popup('Colours struck!', p.x, p.y - 40, 'big');
          break;
        }
        case 'grapple': {
          this.audio.crunch();
          this.rig.shake(1.5);
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup(e.fast ? 'Made fast!' : 'Grappled!', p.x, p.y - 30, 'big');
          break;
        }
        case 'tangle': {
          // Locked together by the ram: said below the ram's own pop-up.
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup('Fouled! Locked together', p.x, p.y + 10, 'raked');
          break;
        }
        case 'castOff': {
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup(e.untangled ? 'Worked free!' : 'Cast off!', p.x, p.y - 30, 'sails');
          break;
        }
        case 'boarded': {
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup('Boarders away!', p.x, p.y - 30, 'raked');
          break;
        }
        case 'melee':
          if (this.#throttle('clash', 0.09)) this.audio.clash(0.5);
          this.#pending(e.lost).cut++;
          if (e.captain) this.#pending(e.lost).captain = true;
          break;
        case 'captured': {
          this.audio.bell();
          const p = this.#project(e.ship.x, 30, e.ship.y);
          this.ui.popup('Carried by boarders!', p.x, p.y - 40, 'big');
          break;
        }
        case 'yield': {
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup(`${e.count} boarder${e.count === 1 ? '' : 's'} yield`, p.x, p.y - 30, 'raked');
          break;
        }
        case 'raft': {
          const p = this.#project(e.x, 0, e.y);
          setTimeout(() => this.ui.popup(`${e.count} on a raft`, p.x, p.y - 20, 'sails'), 900);
          break;
        }
        case 'rescued': {
          const p = this.#project(e.x, 0, e.y);
          const text = e.prisoners ? `${e.prisoners} taken prisoner` : `${e.own} picked up`;
          this.ui.popup(text, p.x, p.y - 20, 'sails');
          break;
        }
        default:
          break;
      }
    }
  }

  // -------------------------------------------------------------- main loop

  /** Lower the map's resolution if drawing it is consistently slow (`ms`: how long this frame's drawing took). */
  #adaptResolution(ms) {
    const p = this.perf;
    p.time += ms;
    p.frames++;
    if (p.frames < 60) return;
    const avg = p.time / p.frames;
    p.time = 0;
    p.frames = 0;
    if (avg > 14 && this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      this.resize();
    }
  }

  /** True while anything on the map is moving, so it must be drawn every frame. */
  get #busy() {
    return this.phase === 'executing'
      || this.input.active || this.rig.settling
      || this.effects.air.length > 0 || this.effects.surface.length > 0
      || this.views.some((v) => v.shudder > 0.02 || Math.abs(v.roll) > 0.02 || (v.ship.sinking && !v.gone));
  }

  frame(dt) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    // Only while a turn plays out do the ships sail; between turns and once the battle is decided they lie hove to.
    const moving = this.phase === 'executing';
    // While the ships sail, the action runs at the chosen watch speed.
    const sdt = moving ? dt * this.speed : dt;

    if (this.phase === 'executing') {
      this.#simulate(sdt);
      this.ui.setGo({ enabled: true, label: this.#speedLabel(), progress: Math.min(1, this.simTime / TURN_TIME), speed: true });
      this.#frameCamera(false);
      if (this.simTime >= TURN_TIME - 1e-6) this.#endTurn();
    } else if (this.phase === 'ending' || this.phase === 'over') {
      // The battle is decided and the ships lie still, as at the end of any turn. Only what
      // the result screen does (a prize scuttled) still has news to tell.
      this.#handleEvents(this.combat.takeEvents());
    }

    this.#flushPopups(sdt);
    this.rig.update(dt);
    this.views.forEach((v) => v.update(sdt, this.time, moving, this.effects));
    this.effects.syncBalls(this.combat.balls);
    this.effects.update(sdt);

    // Firing arcs follow the ships and show reload state: in port and starboard
    // colours for the captain giving orders (you, against the computer), amber for
    // his opponent. Two captains watching a turn together both see their colours.
    const viewer = this.mode === 'one' ? this.player : this.phase === 'planning' ? this.planner : null;
    this.ships.forEach((s, i) => {
      const own = !viewer || s === viewer;
      for (const [arc, on] of [[this.arcs[i].own, own], [this.arcs[i].foe, !own]]) {
        arc.visible = on && s.alive && this.phase !== 'title' && !this.curtain;
        if (!arc.visible) continue;
        arc.setRange(this.#ranges(s));
        arc.setPose(s.x, s.y, s.heading);
        arc.setReload(
          { port: s.reloadFraction('port'), starboard: s.reloadFraction('starboard') },
          this.phase === 'planning' ? 1 : 0.6,
        );
      }
    });

    if (this.phase !== 'title') this.#updateGunUI();
    for (const o of Object.values(this.overlays)) if (o.visible) o.update(this.time);
    if (this.phase === 'planning' && !this.curtain && this.overlay.visible) {
      const p = this.planner;
      const e = this.overlay.endPose;
      const c = this.#project(e.x, 0, e.y);
      const r = this.overlay.handleRadius * 1.1 * this.rig.scale;
      const knots = (v) => (v < 0.05 ? 0 : Math.max(1, Math.round(v * 0.5)));
      this.ui.showSpeedTag(c.x, c.y + r + 6, knots(p.speed), knots(p.command.v1), !p.dismasted);
    } else {
      this.ui.hideSpeedTag();
    }

    // Water on the cards (sails and hands are in the condition panel), and the deck plan if it's open.
    if (this.phase !== 'title') {
      for (const s of this.ships) {
        const b = s.board;
        this.ui.setWater(s.team, s.floodFrac, s.alive ? b.inflow - b.pumping : 0, HOLD.fastLeak);
      }
    }

    // Water bars over ships.
    this.views.forEach((v) => {
      const s = v.ship;
      const p = this.#project(s.x, 0, s.y);
      const offset = 22 * this.rig.scale + 14;
      this.ui.placeShipBar(s, p.x, p.y - offset, p.visible && !v.gone && this.phase !== 'title' && s.alive);
    });

    // Draw the map: every frame while anything moves, otherwise a few times a
    // second, which is plenty for the swell and spares the battery.
    this.idle += dt;
    if (!this.#busy && this.idle < 1 / IDLE_FPS - 0.004) return;
    const drawDt = Math.min(0.1, this.idle);
    this.idle = 0;
    const t0 = performance.now();
    this.#draw(drawDt);
    if (this.phase !== 'title') this.deck.update(this.ships, this.time);
    this.#adaptResolution(performance.now() - t0);
  }

  /**
   * Grappling lines: from each man holding one to where its iron bit on the
   * other ship, sagging a little until they're hauled taut, drawn in pixels
   * like the ships. A ram's lock is a snarl of fouled rigging and timber.
   */
  #drawLines(ctx, cam) {
    const art = artLevel(cam.scale);
    if (art < 0.75) return;
    const p = cam.scale / art;
    const dev = snapper(ctx);
    const world = (ship, lx, ly) => {
      const c = Math.cos(ship.heading);
      const sn = Math.sin(ship.heading);
      return cam.toScreen(ship.x + lx * c - ly * sn, ship.y + lx * sn + ly * c);
    };
    /** A line of pixels along the screen points `pts`, each pixel a pixel of art. */
    const line = (pts, col) => {
      ctx.fillStyle = col;
      for (let k = 0; k < pts.length - 1; k++) {
        const [a, b] = [pts[k], pts[k + 1]];
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / p));
        for (let i = 0; i <= n; i++) {
          const x = a.x + ((b.x - a.x) * i) / n;
          const y = a.y + ((b.y - a.y) * i) / n;
          ctx.fillRect(dev(Math.round(x / p) * p), dev(Math.round(y / p) * p), dev(p), dev(p));
        }
      }
    };
    for (const l of this.combat.boarding.links) {
      if (l.tangled > 0) {
        const at = world(l.b, l.lb.x, l.lb.y);
        const r = Math.max(4, art * 2.4) * p;
        for (let i = 0; i < 5; i++) {
          const a = i * 1.7 + l.a.id;
          const pts = [0, 1, 2].map((k) => ({ x: at.x + Math.cos(a + k * 1.6) * r * (1 - k * 0.2), y: at.y + Math.sin(a + k * 1.6) * r * (1 - k * 0.2) }));
          line(pts, i % 2 ? RAMPS.wood[5] : RAMPS.wood[2]);
        }
      }
      for (const [s, o, at] of [[l.a, l.b, l.lb], [l.b, l.a, l.la]]) {
        let i = 0;
        for (const c of s.board.crew) {
          if (!c.alive || c.aboard || c.prisoner || c.job !== 'grapple') continue;
          const a = world(s, c.x, c.y);
          const b = world(o, at.x + (i++ - 1.5) * 0.9, at.y);
          const sag = Math.max(0, l.rope - GRAPPLE.rest) * 0.3 * cam.scale;
          const pts = [];
          for (let k = 0; k <= 8; k++) {
            const t = k / 8;
            pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + sag * 4 * t * (1 - t) });
          }
          line(pts.map((q) => ({ x: q.x, y: q.y + p })), RAMPS.wood[2]);
          line(pts, RAMPS.wood[5]);
          // The iron, hooked over her rail.
          ctx.fillStyle = RAMPS.iron[1];
          ctx.fillRect(dev(b.x - p), dev(b.y - p), dev(2 * p), dev(2 * p));
        }
      }
    }
  }

  /**
   * The battle map, bottom to top: the sea, the ships' shadows, where each ship could sail, the
   * firing arcs, the plotted course and ghost, foam, the ships, then smoke,
   * shot and spray, and the bearing markers over all.
   */
  #draw(dt) {
    const ctx = this.ctx;
    const pr = this.pixelRatio;
    const { w, h } = this.viewport;
    const cam = this.rig;
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    this.sea.draw(ctx, cam, w, h, this.time, dt);
    const overlays = Object.values(this.overlays).filter((o) => o.visible);
    ctx.imageSmoothingEnabled = false;
    for (const v of this.views) v.drawShadow(ctx, cam);
    for (const o of overlays) o.drawFans(ctx, cam);
    for (const a of this.arcs) {
      a.own.draw(ctx, cam);
      a.foe.draw(ctx, cam);
    }
    for (const o of overlays) o.draw(ctx, cam);
    this.effects.drawSurface(ctx, cam);
    for (const r of this.combat.boarding.rafts) {
      const p = cam.toScreen(r.x, r.y);
      // The castaways hail the nearest ship afloat, whoever's she is.
      let toward = null;
      let best = Infinity;
      for (const s of this.ships) {
        if (!s.alive && s.sinking) continue;
        const d = Math.hypot(s.x - r.x, s.y - r.y);
        if (d < best) { best = d; toward = Math.atan2(s.y - r.y, s.x - r.x); }
      }
      drawRaft(ctx, r, { x: p.x, y: p.y, s: cam.scale, time: this.time, toward });
    }
    for (const v of this.views) v.draw(ctx, cam, this.time, dt);
    this.#drawLines(ctx, cam);
    this.effects.drawAir(ctx, cam);
    for (const o of overlays) o.drawMarkers(ctx, cam);
  }
}
