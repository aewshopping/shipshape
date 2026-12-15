// Ties everything together: renderer, scene, turn phases and the main loop.

import * as THREE from 'three';
import { TURN_TIME, SIM_STEP, GUNS, AMMO, SIDES, CREW, GROG, HOLD } from './config.js';
import { Ship } from './ship.js';
import { Combat, ammoRange, bears } from './combat.js';
import { planEnemyMove } from './ai.js';
import { commandToward, commandFromUV, holdSpeedU, poseAt } from './movement.js';
import { createOcean } from './ocean.js';
import { ShipView } from './shipView.js';
import { ArcDisplay, PlanOverlay, SIDE_COLORS, ENEMY_ARC_COLOR } from './overlay.js';
import { Effects } from './effects.js';
import { CameraRig } from './camera.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { PlanInput } from './input.js';
import { DeckView } from './deckView.js';

const SKY_TOP = new THREE.Color(0x3d9eea);
/** Watch speeds a turn can play out at, and where the choice is kept between visits. */
const SPEEDS = [0.5, 1, 2];
const SPEED_KEY = 'shipshape.speed';
/** Battle settings chosen before the battle, and where they're kept between visits. */
const SETTINGS_KEY = 'shipshape.settings';
const DEFAULT_SETTINGS = { names: { player: 'Admiral Ashby', enemy: 'Admiral Thorne' }, crew: CREW.count };
const NAME_MAX = 24;

/** The battle settings last used, or the defaults. */
function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {}; } catch { /* nothing saved, or spoilt: use the defaults */ }
  const name = (team) => (typeof saved.names?.[team] === 'string' && saved.names[team].trim() ? saved.names[team].trim().slice(0, NAME_MAX) : DEFAULT_SETTINGS.names[team]);
  const crew = Number(saved.crew);
  const ok = Number.isFinite(crew) && crew >= CREW.countMin && crew <= CREW.countMax;
  return { names: { player: name('player'), enemy: name('enemy') }, crew: ok ? Math.round(crew) : DEFAULT_SETTINGS.crew };
}
const HORIZON = new THREE.Color(0xcdeeff);
const SUN_DIR = new THREE.Vector3(-0.45, 0.82, -0.36).normalize();

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.maxPixelRatio);
    this.perf = { time: 0, frames: 0, cooldown: 3 };
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = HORIZON.clone();
    this.scene.fog = new THREE.Fog(HORIZON, 2200, 6000);
    this.rig = new CameraRig(1);

    this.#buildEnvironment();

    this.ui = new UI();
    this.deck = new DeckView();
    this.audio = new Audio();
    this.effects = new Effects(this.scene);
    this.combat = new Combat();
    // A planning overlay for each ship: in two-player games each captain plots his own.
    this.overlays = { player: new PlanOverlay(this.scene, 'player'), enemy: new PlanOverlay(this.scene, 'enemy') };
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
    this.speed = SPEEDS.includes(Number(localStorage.getItem(SPEED_KEY))) ? Number(localStorage.getItem(SPEED_KEY)) : 1;
    this.turn = 1;
    this.simTime = 0;
    this.acc = 0;
    this.time = 0;
    this.goGuard = 0;
    this.hintTurns = { player: 0, enemy: 0 };
    this.pendingDamage = new Map();
    this.grogSeen = new Map(); // ship -> whether her crew were last seen drunk
    this.tmpV = new THREE.Vector3();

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
        this.ui.hideHint();
      },
      onDrag: (kind, p) => this.#dragTo(p),
      onEnd: () => { this.overlay.dragging = null; },
    });

    this.ui.onGo(() => this.#onGo());
    this.ui.onRestart(() => this.restart());
    this.ui.onCard((team) => {
      this.deck.toggle(team);
      this.ui.hideHint();
      this.#refit();
    });
    this.deck.onClose = () => this.#refit();
    this.ui.onFire((side) => this.toggleFire(side));
    this.ui.onAmmo((side) => this.toggleAmmo(side));
    this.ui.onGrog((team) => {
      if (team === this.planner?.team) this.toggleGrog();
    });
    this.ui.onView(() => {
      const v = this.rig.cycleView();
      this.ui.setViewName(v.name);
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
      } else if ((e.key === 'Enter' || e.key === ' ') && this.phase === 'review') {
        e.preventDefault();
        this.#onGo();
      } else if (e.key === 't' || e.key === 'T') {
        this.#cycleSpeed();
      } else if ((e.key === 'r' || e.key === 'R') && this.phase !== 'title') {
        this.ui.restartBtn.click();
      } else if (e.key === 'v' || e.key === 'V') {
        this.ui.viewBtn.click();
      } else if (e.key === 'g' || e.key === 'G') {
        this.toggleGrog();
      } else if (e.key === 'q' || e.key === 'Q') {
        this.toggleFire('port');
      } else if (e.key === 'e' || e.key === 'E') {
        this.toggleFire('starboard');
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
    this.ui.showTitle((mode) => this.#muster(mode));
  }

  /** What a ship's captain is called: the admiral's name from the battle settings (the computer has none). */
  admiral(ship) {
    return this.mode === 'one' && ship === this.enemy ? 'The computer' : this.settings.names[ship.team];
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
        const tidy = (team) => names[team].trim().slice(0, NAME_MAX) || DEFAULT_SETTINGS.names[team];
        const next = { names: { player: tidy('player'), enemy: mode === 'two' ? tidy('enemy') : this.settings.names.enemy }, crew };
        // A fresh pair of admirals starts a fresh score.
        if (next.names.player !== this.settings.names.player || next.names.enemy !== this.settings.names.enemy) this.score = { player: 0, enemy: 0 };
        this.settings = next;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* private browsing: just don't remember them */ }
        this.start(mode);
      },
      () => this.ui.showTitle((m) => this.#muster(m)),
    );
  }

  /** The overlay of the ship whose orders are being given. */
  get overlay() {
    return this.overlays[(this.planner ?? this.player)?.team ?? 'player'];
  }

  #buildEnvironment() {
    const hemi = new THREE.HemisphereLight(0xd8f1ff, 0x1d6b86, 1.5);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.4);
    sun.position.copy(SUN_DIR).multiplyScalar(100);
    this.scene.add(sun);

    this.ocean = createOcean({ sunDir: SUN_DIR, fogColor: HORIZON });
    this.scene.add(this.ocean.mesh);

    const skyGeo = new THREE.SphereGeometry(20000, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTop: { value: SKY_TOP }, uHorizon: { value: HORIZON } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vDir;
        void main(){ float t = clamp(vDir.y * 2.2, 0.0, 1.0); gl_FragColor = vec4(mix(uHorizon, uTop, pow(t, 0.7)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.sky.renderOrder = -2;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.rig.camera.aspect = w / h;
    this.rig.camera.updateProjectionMatrix();
    this.effects.setScale(h * this.renderer.getPixelRatio(), (this.rig.camera.fov * Math.PI) / 180);
    this.viewport = { w, h };
    if (this.phase === 'planning') this.#frameCamera(false);
  }

  // ------------------------------------------------------------------ setup

  #setupBattle() {
    for (const v of this.views) v.dispose(this.scene);
    for (const a of this.arcs) {
      this.scene.remove(a.own.group);
      this.scene.remove(a.foe.group);
    }
    this.ui.clearShipBars();
    this.effects.clear();
    this.combat.reset();
    this.pendingDamage.clear();
    this.grogSeen.clear();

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
    this.views = this.ships.map((s) => new ShipView(s, this.scene));
    // Each ship's arcs come in two colourings: port and starboard for the captain
    // giving orders, amber for the ship he's up against.
    this.arcs = this.ships.map(() => ({
      own: new ArcDisplay(this.scene, SIDE_COLORS, { baseOpacity: 0.13 }),
      foe: new ArcDisplay(this.scene, ENEMY_ARC_COLOR, { baseOpacity: 0.13 }),
    }));
    this.planner = this.player;
    this.enemyAmmo = { ...this.enemy.ammo };
    this.turn = 1;
    this.ui.setTurn(1);
    for (const s of this.ships) {
      this.ui.setWater(s.team, 0, 0);
      this.ui.setSails(s.team, 1);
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
    this.hintTurns = { player: 0, enemy: 0 };
    this.beginPlanning();
  }

  /** Abandon this battle, whatever is happening, and start a fresh one. */
  restart() {
    if (this.phase === 'title') return;
    this.input.cancel();
    this.start();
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
    this.ui.showTitle((mode) => this.#muster(mode));
  }

  /**
   * The big button: Set Sail while planning; while a turn plays out, the watch
   * speed; once two captains have looked over the damage, on to the next turn.
   */
  #onGo() {
    if (this.phase === 'planning') this.endPlanning();
    else if (this.phase === 'executing' && this.time > this.goGuard) this.#cycleSpeed();
    else if (this.phase === 'review' && this.time > this.goGuard) {
      this.turn++;
      this.beginPlanning();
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
      this.enemy.command = planEnemyMove(this.enemy, this.player);
      // Before the first move, either shot can be loaded at no cost.
      if (this.turn === 1) for (const side of SIDES) this.enemy.board.rearm(side);
      // Announce a change of shot on either of the enemy's batteries.
      this.#announceAmmo(this.enemy, this.enemyAmmo);
      this.enemyAmmo = { ...this.enemy.ammo };
      this.#startCaptain(this.player);
      return;
    }
    // Two captains, one screen: each gives his orders in turn without seeing the
    // other's. The Kestrel's captain always goes first, so both know whose turn it is.
    this.turnStart = new Map(this.ships.map((s) => [s, this.#snapshot(s)]));
    this.plans = new Map();
    this.planQueue = [this.enemy];
    this.#startCaptain(this.player);
  }

  /** A ship's shot and guns as they stand, so a captain's choices can be hidden and put back. */
  #snapshot(ship) {
    return { ammo: { ...ship.ammo }, guns: ship.board.guns.map((g) => ({ loaded: g.loaded, progress: g.progress })) };
  }

  #restore(ship, snap) {
    Object.assign(ship.ammo, snap.ammo);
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
    const hints = [
      'Drag the glowing ring to plot your course, then press Set Sail.',
      'Fire as she bears starts on for both sides: each gun fires as soon as it can hit. Tap Fire port (red) or Fire starboard (green) to turn it off or on again. Before your first move you can also change shot for free.',
      'The orange fan shows everywhere the enemy can reach. A marker on your course shows where your guns would bear if they held their course.',
      'Guns fire at the first chance they get, even at long range. Cancel the order to hold your fire for a better shot.',
      'Close-range and stern shots hit hardest. Firing in a hard turn spreads the shot.',
      'Each side loads its own shot: chain shreds sails, round sinks ships. Ram square into their side at full speed to cripple them.',
      'Tap a ship\'s card (or press S) to see her deck: crew, guns, leaks and the water in the hold.',
      `Serve out the grog (tap 🥃 on your ship's card, or G) once a battle: for ${GROG.turns} turns your crews load twice as fast, but their shot scatters ${Math.round((GROG.scatter - 1) * 100)}% wider.`,
    ];
    const n = this.hintTurns[ship.team]++;
    if (n < hints.length) this.ui.showHint(hints[n]);
    else this.ui.hideHint();
    if (two) {
      this.curtain = true;
      this.ui.showHandover(
        { team: ship.team, admiral: this.admiral(ship), ship: ship.name, other: this.admiral(ship.foe), turn: this.turn, intro: this.turn === 1 && n === 0 && ship === this.player },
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
      // Put his choice of shot aside and show her as she was, so the next
      // captain can't read it off her guns; it's all applied when she sails.
      this.plans.set(p, { ammo: { ...p.ammo } });
      if (this.planQueue.length) {
        this.#restore(p, this.turnStart.get(p));
        this.#startCaptain(this.planQueue.shift());
        return;
      }
      for (const [ship, plan] of this.plans) {
        const before = this.turnStart.get(ship);
        Object.assign(ship.ammo, plan.ammo);
        if (this.turn === 1) for (const side of SIDES) if (plan.ammo[side] !== before.ammo[side]) ship.board.rearm(side);
        this.#announceAmmo(ship, before.ammo);
      }
      // Reveal both captains' courses as the ships sail.
      for (const o of Object.values(this.overlays)) {
        o.setOrders({ port: null, starboard: null });
        o.setReveal(true);
        o.visible = true;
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
    this.ui.hideHint();
    this.ui.setPhase('Under sail…');
    this.ui.setGo({ enabled: true, label: this.#speedLabel(), progress: 0, speed: true });
  }

  #endTurn() {
    const dead = this.ships.filter((s) => !s.alive);
    if (dead.length) {
      this.phase = 'ending';
      this.endTimer = 4;
      const fate = (s) => (s.struck ? `${s.name} strikes her colours!` : `${s.name} is sinking!`);
      this.ui.setPhase(dead.length === 2 ? 'Both ships are lost!' : fate(dead[0]));
      this.ui.setGo({ enabled: false, label: 'Battle over', progress: 1 });
      this.ui.setActiveCard(null);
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

  #finish() {
    this.phase = 'over';
    const p = this.player;
    const e = this.enemy;
    const lines = [
      `${p.name}: ${p.board.crewAlive} of ${p.complement} crew left. ${e.name}: ${e.board.crewAlive}.`,
      `The battle lasted ${this.turn} turn${this.turn === 1 ? '' : 's'}.`,
    ];
    let result;
    if (!p.alive && !e.alive) {
      result = { title: 'Both Ships Lost', text: 'Neither crew will see port again.', cls: 'draw' };
    } else if (this.mode === 'two') {
      // Name the winner; keep a running score for rematches.
      const [won, lost] = p.alive ? [p, e] : [e, p];
      this.score[won.team]++;
      result = {
        title: `${this.admiral(won)} Wins!`,
        text: lost.struck ? `Too few hands left to fight her: the ${lost.name} strikes her colours.` : `The ${lost.name} goes to the bottom.`,
        cls: won.team === 'player' ? 'p1' : 'p2',
      };
      lines.push(`Score: ${this.admiral(p)} ${this.score.player}, ${this.admiral(e)} ${this.score.enemy}`);
    } else if (!e.alive) {
      result = { title: `Victory, ${this.admiral(p)}!`, text: e.struck ? 'The Black Gannet strikes her colours. She is your prize.' : 'The Black Gannet slips beneath the waves.', cls: 'win' };
    } else {
      result = p.struck
        ? { title: 'Defeat', text: 'Too few hands left to fight her: the Kestrel strikes her colours.', cls: 'lose' }
        : { title: 'Sunk!', text: 'The Kestrel is lost. Try a sharper course.', cls: 'lose' };
    }
    this.ui.showResult({ ...result, lines }, () => this.start(), () => this.#menu());
  }

  // --------------------------------------------------------------- planning

  #pick(cx, cy) {
    const ndc = new THREE.Vector2((cx / this.viewport.w) * 2 - 1, -(cy / this.viewport.h) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.rig.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { x: hit.x, y: hit.z };
  }

  #project(x, y, z) {
    this.tmpV.set(x, y, z).project(this.rig.camera);
    return {
      x: (this.tmpV.x * 0.5 + 0.5) * this.viewport.w,
      y: (-this.tmpV.y * 0.5 + 0.5) * this.viewport.h,
      visible: this.tmpV.z < 1,
    };
  }

  /** What is under the pointer: the ghost or open sea. */
  #grab(px, py, world) {
    const wpp = this.rig.worldPerPixel(this.viewport.h);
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

  /** Give or cancel the order to fire as she bears. */
  toggleFire(side) {
    if (this.phase !== 'planning' || this.curtain) return;
    const p = this.planner;
    if (p.orders[side]) {
      p.orders[side] = false;
    } else {
      if (!p.alive || !p.board.sideGuns(side).length) return;
      p.orders[side] = true;
      this.ui.hideHint();
    }
    this.#refreshPlan();
  }

  /**
   * Order the grog served out (or countermand it) for the ship being planned.
   * It's served as she sails, once a battle; in two-player games the order is
   * only seen once both ships are under way.
   */
  toggleGrog() {
    const p = this.planner;
    if (this.phase !== 'planning' || this.curtain || !p?.alive || p.grogServed) return;
    p.grogOrder = !p.grogOrder;
    this.ui.hideHint();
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
      worldPerPx: this.rig.worldPerPixel(this.viewport.h),
      reload,
      range: this.#ranges(p),
    });
    this.overlay.setOrders(bearing);
  }

  /** Keep the Fire and ammo buttons in step with the guns. */
  #updateGunUI() {
    const p = this.planner ?? this.player;
    const planning = this.phase === 'planning';
    const b = p.board;
    for (const side of SIDES) {
      // During the turn, show the order standing until the guns go off.
      const order = planning ? p.orders[side] : p.activeOrders[side] && p.alive;
      const working = b.sideGuns(side).length;
      const loaded = b.readyGuns(side).length;
      const thisTurn = b.gunsThisTurn(side); // loaded (or loading) and with hands to fire them
      let status;
      if (!working) {
        status = 'Guns lost';
      } else if (order) {
        status = !planning ? 'As she bears' : thisTurn ? `As she bears (${thisTurn})` : 'As she bears: loading';
      } else if (!planning) {
        const manned = b.mannedGuns(side).length;
        status = manned ? `${manned} manned` : loaded ? `${loaded} loaded` : 'Reloading';
      } else if (loaded && thisTurn) {
        status = thisTurn === working ? `${thisTurn} loaded` : `${thisTurn} of ${working} ready`;
      } else if (thisTurn) {
        status = `Ready at ${p.readyAt(side).toFixed(1)}s`;
      } else if (Number.isFinite(p.readyIn(side))) {
        const turns = Math.ceil(p.readyIn(side) / TURN_TIME - 1e-6) - 1;
        status = turns <= 1 ? 'Next turn' : `In ${turns} turns`;
      } else {
        status = 'No gun crews';
      }
      this.ui.setGun(side, {
        status,
        armed: !!order,
        enabled: planning && working > 0 && p.alive,
        progress: p.reloadFraction(side),
      });
      this.ui.setAmmo(side, {
        name: AMMO[p.ammo[side]].name,
        kind: p.ammo[side],
        warn: b.sideGuns(side).some((g) => g.loaded && g.loaded !== p.ammo[side]),
        enabled: planning && p.alive,
      });
    }
    // Each card's 🥃: only the captain giving orders can serve his, and only he sees it ordered.
    for (const s of this.ships) {
      const mine = s === p && planning && !this.curtain;
      this.ui.setGrog(s.team, {
        state: s.grogServed ? 'used' : mine && s.grogOrder ? 'ordered' : 'ready',
        enabled: mine && s.alive && !s.grogServed,
      });
    }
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
    const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    const add = (x, z, r) => {
      box.minX = Math.min(box.minX, x - r);
      box.maxX = Math.max(box.maxX, x + r);
      box.minZ = Math.min(box.minZ, z - r);
      box.maxZ = Math.max(box.maxZ, z + r);
    };
    add(p.x, p.y, 34);
    add(e.x, e.y, 40);
    if (this.phase === 'planning' || this.phase === 'title') {
      // Everywhere the player could plot a move to.
      for (const fan of [this.overlay.fan, this.overlay.enemyFan]) {
        const pos = fan.positions;
        for (let i = 0; i < pos.count; i += 3) add(pos.getX(i), pos.getZ(i), 24);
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
    this.rig.frame(box, {
      immediate,
      viewportH: this.viewport.h,
      padTop: panel && small ? panel.bottom + 10 : small ? 190 : 120,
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
      pd = { ship, hits: 0, holes: 0, killed: 0, shot: 0, guns: 0, pumps: 0, torn: 0, masts: [], raked: false, rammed: false, timer: 0.35 };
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
      if (pd.guns) lines.push([pd.guns === 1 ? 'Gun dismounted' : `${pd.guns} guns dismounted`, who]);
      if (pd.pumps) lines.push([pd.pumps === 1 ? 'Pump wrecked!' : 'Both pumps wrecked!', 'raked']);
      if (pd.shot) lines.push([`Musket fire: ${pd.shot} killed`, who]);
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
          const d = Math.hypot(e.x - listener.x, e.y - listener.z);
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
          setTimeout(() => this.ui.popup('Sunk!', p.x, p.y - 40, 'big'), 350);
          break;
        }
        case 'musket': {
          this.effects.musket(e);
          this.audio.musket(Math.hypot(e.x - listener.x, e.y - listener.z));
          if (e.killed) this.#pending(e.ship).shot += e.killed;
          break;
        }
        case 'struck': {
          this.audio.bell();
          const p = this.#project(e.ship.x, 30, e.ship.y);
          this.ui.popup('Colours struck!', p.x, p.y - 40, 'big');
          break;
        }
        default:
          break;
      }
    }
  }

  // -------------------------------------------------------------- main loop

  /** Lower the render resolution if frames are consistently slow. */
  #adaptResolution(dt) {
    const p = this.perf;
    p.cooldown -= dt;
    p.time += dt;
    p.frames++;
    if (p.time < 2) return;
    const avg = p.time / p.frames;
    p.time = 0;
    p.frames = 0;
    if (p.cooldown > 0) return;
    const pr = this.renderer.getPixelRatio();
    if (avg > 1 / 40 && pr > 1) {
      this.renderer.setPixelRatio(Math.max(1, pr - 0.25));
      this.resize();
      p.cooldown = 2;
    }
  }

  frame(dt) {
    this.#adaptResolution(Math.min(dt, 0.25));
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const moving = this.phase === 'executing' || this.phase === 'ending' || this.phase === 'over';
    // While the ships sail, the action runs at the chosen watch speed.
    const sdt = moving ? dt * this.speed : dt;

    if (this.phase === 'executing') {
      this.#simulate(sdt);
      this.ui.setGo({ enabled: true, label: this.#speedLabel(), progress: Math.min(1, this.simTime / TURN_TIME), speed: true });
      this.#frameCamera(false);
      if (this.simTime >= TURN_TIME - 1e-6) this.#endTurn();
    } else if (this.phase === 'ending' || this.phase === 'over') {
      this.#simulate(sdt);
      this.#frameCamera(false);
      if (this.phase === 'ending') {
        this.endTimer -= sdt;
        if (this.endTimer <= 0) this.#finish();
      }
    }

    this.#flushPopups(sdt);

    this.rig.update(dt);
    this.ocean.update(this.time, this.rig.target);
    this.sky.position.copy(this.rig.camera.position);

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
      const r = (this.overlay.handleRadius * 1.1) / this.rig.worldPerPixel(this.viewport.h);
      const knots = (v) => (v < 0.05 ? 0 : Math.max(1, Math.round(v * 0.5)));
      this.ui.showSpeedTag(c.x, c.y + r + 6, knots(p.speed), knots(p.command.v1), !p.dismasted);
    } else {
      this.ui.hideSpeedTag();
    }

    // Water and sails on the cards, and the deck plan if it's open.
    if (this.phase !== 'title') {
      for (const s of this.ships) {
        const b = s.board;
        this.ui.setWater(s.team, s.floodFrac, s.alive ? b.inflow - b.pumping : 0, HOLD.fastLeak);
        this.ui.setSails(s.team, s.sailFrac);
        const crew = b.crewAlive;
        this.ui.setCrew(s.team, {
          alive: crew,
          complement: b.complement,
          drunk: s.drunk,
          level: crew <= b.strikeAt + 4 ? 'bad' : crew < b.sailHands ? 'warn' : '',
        });
      }
      this.deck.update(this.ships, this.time);
    }

    // A drunken haze at the edges of the screen while your own crew are in their cups:
    // yours against the computer, the planning captain's, or either as two captains watch.
    const haze = this.phase === 'title' || this.curtain ? false
      : this.mode === 'one' ? this.player.drunk
        : this.phase === 'planning' ? this.planner.drunk : this.ships.some((s) => s.drunk);
    document.body.classList.toggle('grog', haze);
    // Call out a tot of grog served, or worn off, over the ship.
    for (const s of this.ships) {
      if (s.drunk === !!this.grogSeen.get(s)) continue;
      this.grogSeen.set(s, s.drunk);
      if (!s.alive) continue;
      const at = this.#project(s.x, 0, s.y);
      this.ui.popup(s.drunk ? 'Grog served!' : 'Sober again', at.x, at.y - 80, 'grog');
    }

    // Water bars over ships.
    this.views.forEach((v) => {
      const s = v.ship;
      const p = this.#project(s.x, 0, s.y);
      const offset = 24 / this.rig.worldPerPixel(this.viewport.h) + 14;
      this.ui.placeShipBar(s, p.x, p.y - offset, p.visible && !v.gone && this.phase !== 'title' && s.alive);
    });

    this.renderer.render(this.scene, this.rig.camera);
  }
}
