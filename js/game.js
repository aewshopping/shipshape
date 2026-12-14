// Ties everything together: renderer, scene, turn phases and the main loop.

import * as THREE from 'three';
import { TURN_TIME, SIM_STEP, SHIP, GUNS } from './config.js';
import { Ship } from './ship.js';
import { Combat } from './combat.js';
import { planEnemyMove } from './ai.js';
import { commandToward, commandFromUV, holdSpeedU } from './movement.js';
import { createOcean } from './ocean.js';
import { ShipView } from './shipView.js';
import { ArcDisplay, PlanOverlay } from './overlay.js';
import { Effects } from './effects.js';
import { CameraRig } from './camera.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { PlanInput } from './input.js';

const SKY_TOP = new THREE.Color(0x3d9eea);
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
    this.audio = new Audio();
    this.effects = new Effects(this.scene);
    this.combat = new Combat();
    this.overlay = new PlanOverlay(this.scene, 'player');
    this.overlay.visible = false;

    this.ships = [];
    this.views = [];
    this.arcs = [];
    this.phase = 'title';
    this.turn = 1;
    this.simTime = 0;
    this.acc = 0;
    this.time = 0;
    this.hintTurns = 0;
    this.pendingDamage = new Map();
    this.tmpV = new THREE.Vector3();

    this.input = new PlanInput(canvas, {
      enabled: () => this.phase === 'planning',
      pick: (x, y) => this.#pick(x, y),
      handle: () => this.#handleScreen(),
      handleWorld: () => (this.overlay.endPose ? { x: this.overlay.endPose.x, y: this.overlay.endPose.y } : null),
      onStart: () => {
        this.overlay.dragging = true;
        this.ui.hideHint();
      },
      onDrag: (p) => this.#dragTo(p),
      onEnd: () => { this.overlay.dragging = false; },
    });

    this.ui.onGo(() => this.endPlanning());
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
      if ((e.key === 'Enter' || e.key === ' ') && this.phase === 'planning') {
        e.preventDefault();
        this.endPlanning();
      } else if (e.key === 'v' || e.key === 'V') {
        this.ui.viewBtn.click();
      }
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.#setupBattle();
    this.ui.setGo({ enabled: false, label: 'Set Sail' });
    this.ui.setPhase('Ready');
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
    for (const a of this.arcs) this.scene.remove(a.group);
    this.ui.clearShipBars();
    this.effects.clear();
    this.combat.reset();
    this.pendingDamage.clear();

    // Start on opposite tacks, a little out of range.
    const a = Math.random() * Math.PI * 2;
    const r = 105;
    this.player = new Ship({ name: 'Kestrel', team: 'player', x: -Math.cos(a) * r, y: -Math.sin(a) * r, heading: a + 0.5 });
    this.enemy = new Ship({ name: 'Black Gannet', team: 'enemy', x: Math.cos(a) * r, y: Math.sin(a) * r, heading: a + Math.PI + 0.5 });
    // Keep the player starting roughly heading "up" the screen for orientation.
    this.ships = [this.player, this.enemy];
    this.views = this.ships.map((s) => new ShipView(s, this.scene));
    this.arcs = [
      new ArcDisplay(this.scene, 0xd9f6ff, { baseOpacity: 0.14 }),
      new ArcDisplay(this.scene, 0xff6b5e, { baseOpacity: 0.16 }),
    ];
    this.turn = 1;
    this.ui.setTurn(1);
    this.ui.setHealth('player', 1);
    this.ui.setHealth('enemy', 1);
    this.ui.setSails('player', 1);
    this.ui.setSails('enemy', 1);
    this.overlay.setStart(this.player);
    this.#frameCamera(true);
  }

  start() {
    this.audio.unlock();
    this.ui.setSound(this.audio.enabled);
    this.ui.hideOverlay();
    document.body.classList.remove('title');
    if (this.phase !== 'title') this.#setupBattle();
    this.hintTurns = 0;
    this.beginPlanning();
  }

  // ----------------------------------------------------------------- phases

  beginPlanning() {
    this.phase = 'planning';
    this.enemy.command = planEnemyMove(this.enemy, this.player);
    // Default plan: hold the current speed and keep the same rudder.
    const p = this.player;
    p.command = commandFromUV(holdSpeedU(p), p.command.v ?? 0, p);
    this.overlay.setStart(p);
    this.#frameCamera(false);
    this.#refreshPlan();
    this.overlay.visible = true;
    this.ui.setTurn(this.turn);
    this.ui.setPhase(p.dismasted ? (p.speed > 0.5 ? 'Sails gone: drifting' : 'Dead in the water!') : 'Plot your course');
    this.ui.setGo({ enabled: true, label: 'Set Sail', progress: 0 });
    const hints = [
      'Drag the glowing ring to plot your course, then press Set Sail.',
      'Ships have momentum: speed can only change a little each turn. Short moves turn tighter.',
      'Fire through the enemy\'s stern for double damage, or ram their side with your bow!',
    ];
    if (this.hintTurns < hints.length) this.ui.showHint(hints[this.hintTurns]);
    else this.ui.hideHint();
    this.hintTurns++;
  }

  endPlanning() {
    if (this.phase !== 'planning') return;
    this.audio.unlock();
    this.input.cancel();
    this.phase = 'executing';
    this.simTime = 0;
    this.acc = 0;
    for (const s of this.ships) s.beginTurn();
    this.overlay.visible = false;
    this.ui.hideHint();
    this.ui.setPhase('Under sail…');
    this.ui.setGo({ enabled: false, label: 'Sailing…', progress: 0 });
  }

  #endTurn() {
    const dead = this.ships.filter((s) => !s.alive);
    if (dead.length) {
      this.phase = 'ending';
      this.endTimer = 4;
      this.ui.setPhase(dead.length === 2 ? 'Both ships are going down!' : `${dead[0].name} is sinking!`);
      this.ui.setGo({ enabled: false, label: 'Battle over', progress: 1 });
      return;
    }
    this.turn++;
    this.beginPlanning();
  }

  #finish() {
    this.phase = 'over';
    const pDead = !this.player.alive;
    const eDead = !this.enemy.alive;
    const kind = pDead && eDead ? 'draw' : eDead ? 'win' : 'lose';
    this.ui.showResult(kind, this.turn, () => this.start());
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

  #handleScreen() {
    const e = this.overlay.endPose;
    if (!e) return null;
    const c = this.#project(e.x, 0, e.y);
    const r = this.overlay.handleRadius / this.rig.worldPerPixel(this.viewport.h);
    return { x: c.x, y: c.y, r };
  }

  #dragTo(p) {
    this.player.command = commandToward(this.player, p.x, p.y);
    this.#refreshPlan();
  }

  #refreshPlan() {
    const reload = {};
    // Show what the guns will look like at the end of the move.
    for (const side of ['port', 'starboard']) {
      reload[side] = Math.min(1, (GUNS.reload - this.player.reload[side] + TURN_TIME) / GUNS.reload);
    }
    this.overlay.setPlan(this.player.pose, this.player.command, {
      worldPerPx: this.rig.worldPerPixel(this.viewport.h),
      reload,
    });
  }

  #frameCamera(immediate) {
    const p = this.player;
    const e = this.enemy;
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
      const pos = this.overlay.fan.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) add(pos.getX(i), pos.getZ(i), 24);
    } else {
      // Look ahead along both ships' courses so the camera leads the action.
      for (const s of this.ships) {
        const f = s.forward;
        add(s.x + f.x * s.speed * 1.5, s.y + f.y * s.speed * 1.5, 40);
      }
    }
    const small = this.viewport.w < 560;
    this.rig.frame(box, {
      immediate,
      viewportH: this.viewport.h,
      padTop: small ? 190 : 120,
      padBottom: 110,
      padSide: 10,
    });
  }

  // ------------------------------------------------------------- simulation

  #simulate(dt) {
    this.acc += dt;
    let steps = 0;
    while (this.acc >= SIM_STEP && steps < 8) {
      this.acc -= SIM_STEP;
      steps++;
      if (this.phase === 'executing' && this.simTime >= TURN_TIME - 1e-6) break;
      for (const s of this.ships) s.step(SIM_STEP);
      this.combat.update(SIM_STEP, this.ships);
      this.simTime += SIM_STEP;
      this.#handleEvents(this.combat.takeEvents());
    }
    if (steps >= 8) this.acc = 0; // tab was in the background; don't spiral
  }

  /** Damage is gathered for a moment so a whole broadside shows as one pop-up. */
  #pending(ship) {
    let pd = this.pendingDamage.get(ship.id);
    if (!pd) {
      pd = { ship, hull: 0, sails: 0, raked: false, rammed: false, dismasted: false, timer: 0.3 };
      this.pendingDamage.set(ship.id, pd);
    }
    return pd;
  }

  #flushPopups(dt) {
    for (const [id, pd] of this.pendingDamage) {
      pd.timer -= dt;
      if (pd.timer > 0) continue;
      this.pendingDamage.delete(id);
      const p = this.#project(pd.ship.x, 0, pd.ship.y);
      const side = pd.ship.team === 'player' ? 'on-player' : 'on-enemy';
      let y = p.y - 20;
      if (pd.hull > 0) {
        if (pd.rammed) this.ui.popup(`Rammed! -${pd.hull}`, p.x, y, 'raked');
        else if (pd.raked) this.ui.popup(`Raked! -${pd.hull}`, p.x, y, 'raked');
        else this.ui.popup(`-${pd.hull}`, p.x, y, side);
        y += 34;
      }
      if (pd.dismasted) {
        this.ui.popup('Sails destroyed!', p.x, y, 'sails');
      } else if (pd.sails > 0) {
        this.ui.popup(`Sails -${pd.sails}`, p.x, y, 'sails');
      }
    }
  }

  #handleEvents(events) {
    const listener = this.rig.target;
    for (const e of events) {
      const view = e.ship ? this.views[this.ships.indexOf(e.ship)] : null;
      switch (e.type) {
        case 'broadside':
          view?.recoil(e.side);
          break;
        case 'shot': {
          this.effects.muzzle(e);
          const d = Math.hypot(e.x - listener.x, e.y - listener.z);
          this.audio.boom(0.8, d);
          this.rig.shake(e.ship === this.player ? 0.5 : 0.3);
          break;
        }
        case 'splash':
          this.effects.splash(e.x, e.y);
          this.audio.splash(0.5);
          break;
        case 'hit': {
          this.effects.hit(e);
          view?.hit();
          this.audio.crack(e.face === 'stern' ? 1 : 0.8);
          this.rig.shake(e.ship === this.player ? 2.2 : 1.0);
          const pd = this.#pending(e.ship);
          pd.hull += e.damage;
          if (e.face === 'stern' && !e.scrape) pd.raked = true;
          this.ui.setHealth(e.ship.team, e.ship.health / e.ship.maxHealth);
          break;
        }
        case 'sailHit': {
          this.effects.sailHit(e);
          this.audio.rip();
          const pd = this.#pending(e.ship);
          pd.sails += e.damage;
          if (e.dismasted) pd.dismasted = true;
          this.ui.setSails(e.ship.team, e.ship.sailFrac);
          break;
        }
        case 'ram': {
          this.effects.ram(e);
          view?.hit();
          this.views[this.ships.indexOf(e.by)]?.hit();
          this.audio.crunch();
          this.rig.shake(4);
          const pd = this.#pending(e.ship);
          pd.hull += e.damage;
          pd.rammed = true;
          this.#pending(e.by).hull += e.selfDamage;
          for (const s of [e.ship, e.by]) this.ui.setHealth(s.team, s.health / s.maxHealth);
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

    if (this.phase === 'executing') {
      this.#simulate(dt);
      this.ui.setGo({ enabled: false, progress: Math.min(1, this.simTime / TURN_TIME) });
      this.#frameCamera(false);
      if (this.simTime >= TURN_TIME - 1e-6) this.#endTurn();
    } else if (this.phase === 'ending' || this.phase === 'over') {
      this.#simulate(dt);
      this.#frameCamera(false);
      if (this.phase === 'ending') {
        this.endTimer -= dt;
        if (this.endTimer <= 0) this.#finish();
      }
    }

    const moving = this.phase === 'executing' || this.phase === 'ending' || this.phase === 'over';

    this.#flushPopups(dt);

    this.rig.update(dt);
    this.ocean.update(this.time, this.rig.target);
    this.sky.position.copy(this.rig.camera.position);

    this.views.forEach((v) => v.update(dt, this.time, moving, this.effects));
    this.effects.syncBalls(this.combat.balls);
    this.effects.update(dt);

    // Firing arcs follow the ships and show reload state.
    this.ships.forEach((s, i) => {
      const arc = this.arcs[i];
      arc.visible = s.alive && this.phase !== 'title';
      arc.setPose(s.x, s.y, s.heading);
      arc.setReload(
        { port: s.reloadFraction('port'), starboard: s.reloadFraction('starboard') },
        this.phase === 'planning' ? 1 : 0.6,
      );
    });

    if (this.overlay.visible) {
      this.overlay.update(this.time);
      const e = this.overlay.endPose;
      const c = this.#project(e.x, 0, e.y);
      const r = (this.overlay.handleRadius * 1.1) / this.rig.worldPerPixel(this.viewport.h);
      const knots = (v) => Math.round(v * 0.5);
      this.ui.showSpeedTag(c.x, c.y + r + 6, knots(this.player.speed), knots(this.player.command.v1));
    } else {
      this.ui.hideSpeedTag();
    }

    // Health bars over ships.
    this.views.forEach((v) => {
      const s = v.ship;
      const p = this.#project(s.x, 0, s.y);
      const offset = 24 / this.rig.worldPerPixel(this.viewport.h) + 14;
      this.ui.placeShipBar(s, p.x, p.y - offset, p.visible && !v.gone && this.phase !== 'title' && s.alive);
    });

    this.renderer.render(this.scene, this.rig.camera);
  }
}
