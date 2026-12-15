// Flat on-the-water planning graphics: where each ship can reach, the
// planned course, the ghost ship at the end point, broadside firing arcs and
// markers showing where ordered broadsides would bear.

import * as THREE from 'three';
import { GUNS, SIDES, TURN_TIME } from './config.js';
import { commandFromUV, poseAt } from './movement.js';
import { buildGhostModel } from './shipModel.js';

export const SIDE_COLORS = { port: 0xff5d5d, starboard: 0x3fe08a }; // navigation-light colours
export const ENEMY_ARC_COLOR = 0xffbe3d;

/** Material that draws over the ocean but under the ships. */
function surfaceMaterial(color, opacity) {
  return new THREE.MeshBasicMaterial({
    color,
    opacity,
    transparent: false,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

const OVERLAY_Y = 0.5;

/** Broadside wedges that follow a ship and show reload state. */
export class ArcDisplay {
  /**
   * @param {THREE.Scene} scene
   * @param {number|{port:number,starboard:number}} color one colour or one per side
   */
  constructor(scene, color, { baseOpacity = 0.2, renderOrder = 1, sides = SIDES, range = GUNS.range } = {}) {
    this.group = new THREE.Group();
    this.baseOpacity = baseOpacity;
    this.sides = {};
    for (const side of sides) {
      const c = typeof color === 'object' ? color[side] : color;
      const centre = side === 'starboard' ? -Math.PI / 2 : Math.PI / 2;
      const start = centre - GUNS.arcHalf;
      const len = GUNS.arcHalf * 2;
      const fill = new THREE.Mesh(new THREE.BufferGeometry(), surfaceMaterial(c, baseOpacity));
      fill.renderOrder = renderOrder;
      const edge = new THREE.Mesh(new THREE.BufferGeometry(), surfaceMaterial(c, 0.75));
      edge.renderOrder = renderOrder;
      this.group.add(fill, edge);
      this.sides[side] = { fill, edge, start, len, lastFrac: -1, lastRange: -1 };
    }
    this.group.position.y = OVERLAY_Y;
    scene.add(this.group);
    this.setRange(range);
  }

  set visible(v) {
    this.group.visible = v;
  }

  /** Change the drawn range (e.g. shorter for chain shot): a number, or {port, starboard}. */
  setRange(range) {
    for (const side of Object.keys(this.sides)) {
      const s = this.sides[side];
      const r = typeof range === 'number' ? range : range[side] ?? GUNS.range;
      s.range = r;
      if (s.lastRange === r) continue;
      s.lastRange = r;
      s.lastFrac = -1;
      s.fill.geometry.dispose();
      const g = new THREE.RingGeometry(4, r, 24, 1, s.start, s.len);
      g.rotateX(-Math.PI / 2);
      s.fill.geometry = g;
    }
  }

  setPose(x, z, heading) {
    this.group.position.set(x, OVERLAY_Y, z);
    this.group.rotation.y = -heading;
  }

  /** fracs: {port, starboard} reload fractions in [0,1]; 1 = loaded. */
  setReload(fracs, emphasis = 1) {
    for (const side of Object.keys(this.sides)) {
      const s = this.sides[side];
      const f = Math.round((fracs[side] ?? 1) * 40) / 40;
      const loaded = f >= 1;
      s.fill.material.opacity = this.baseOpacity * emphasis * (loaded ? 1 : 0.35);
      s.edge.material.opacity = (loaded ? 0.9 : 0.55) * emphasis;
      if (f !== s.lastFrac) {
        s.lastFrac = f;
        s.edge.geometry.dispose();
        const len = Math.max(0.001, s.len * f);
        const g = new THREE.RingGeometry(s.range - 3, s.range, 24, 1, s.start + (s.len - len) / 2, len);
        g.rotateX(-Math.PI / 2);
        s.edge.geometry = g;
      }
    }
  }
}

/** A filled region covering every end point a ship can reach this turn. */
class ReachFan {
  constructor(parent, color, opacity) {
    this.NU = 6;
    this.NV = 24;
    const verts = new Float32Array((this.NU + 1) * (this.NV + 1) * 3);
    const idx = [];
    for (let i = 0; i < this.NU; i++) {
      for (let j = 0; j < this.NV; j++) {
        const a = i * (this.NV + 1) + j;
        const c = a + (this.NV + 1);
        idx.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, surfaceMaterial(color, opacity));
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  setShip(ship) {
    const pose = ship.pose;
    const pos = this.mesh.geometry.attributes.position;
    for (let i = 0; i <= this.NU; i++) {
      for (let j = 0; j <= this.NV; j++) {
        const p = poseAt(pose, commandFromUV(i / this.NU, (j / this.NV) * 2 - 1, ship));
        pos.setXYZ(i * (this.NV + 1) + j, p.x, OVERLAY_Y, p.y);
      }
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }

  get positions() {
    return this.mesh.geometry.attributes.position;
  }
}

/** Planning overlay for one ship: her reach, the course plotted, the ghost at its end and bearing markers. */
export class PlanOverlay {
  constructor(scene, team) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.fan = new ReachFan(this.group, 0xffffff, 0.13);
    this.enemyFan = new ReachFan(this.group, ENEMY_ARC_COLOR, 0.1);

    // Course ribbon (rebuilt as the plan changes).
    this.path = new THREE.Mesh(new THREE.BufferGeometry(), surfaceMaterial(0xffffff, 0.95));
    this.path.renderOrder = 2;
    this.path.frustumCulled = false;
    this.group.add(this.path);

    // Ghost ship at the end of the course.
    const ghost = buildGhostModel(team);
    this.ghost = ghost.root;
    this.ghostMat = ghost.material;
    this.group.add(this.ghost);

    // Grab handle ring around the ghost.
    this.handle = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), surfaceMaterial(0xffcf5a, 0.95));
    this.handle.geometry.rotateX(-Math.PI / 2);
    this.handle.renderOrder = 3;
    this.group.add(this.handle);
    this.handleFill = new THREE.Mesh(new THREE.CircleGeometry(1, 48), surfaceMaterial(0xffcf5a, 0.16));
    this.handleFill.geometry.rotateX(-Math.PI / 2);
    this.handleFill.renderOrder = 2;
    this.group.add(this.handleFill);

    // Faint arcs at the planned end point.
    this.ghostArcs = new ArcDisplay(scene, 0xffffff, { baseOpacity: 0.06, renderOrder: 1 });

    // Bearing markers: where a side ordered to fire as she bears would first
    // bear if the enemy held its course. A disc on the course plus that arc.
    this.markers = {};
    for (const side of SIDES) {
      const color = SIDE_COLORS[side];
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 32), surfaceMaterial(color, 0.7));
      disc.geometry.rotateX(-Math.PI / 2);
      disc.renderOrder = 4;
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.2, 32), surfaceMaterial(0xffffff, 0.8));
      ring.geometry.rotateX(-Math.PI / 2);
      ring.renderOrder = 4;
      const g = new THREE.Group();
      g.add(disc, ring);
      g.visible = false;
      this.group.add(g);
      const arc = new ArcDisplay(scene, color, { baseOpacity: 0.24, renderOrder: 2, sides: [side] });
      arc.visible = false;
      this.markers[side] = { group: g, arc, time: null, pose: null };
    }

    this.samples = [];
    this.endPose = null;
    this.handleRadius = 24;
    this.markerRadius = 9;
    this.dragging = null; // 'ghost' | null
    this._visible = true;
    this.reveal = false;
    this.enemyFanOn = true;
  }

  set visible(v) {
    this._visible = v;
    this.group.visible = v;
    this.ghostArcs.visible = v && !this.reveal;
    for (const side of SIDES) {
      const m = this.markers[side];
      m.arc.visible = v && m.time != null && !this.reveal;
    }
  }

  /**
   * Reveal mode, for watching a two-player turn: only the course that was
   * plotted and the ghost at its end, so both captains see what the other meant to do.
   */
  setReveal(on) {
    this.reveal = on;
    this.fan.mesh.visible = !on;
    this.enemyFan.mesh.visible = !on && this.enemyFanOn;
    this.handle.visible = !on;
    this.handleFill.visible = !on;
    this.visible = this._visible;
    this.#placeMarkers();
  }

  get visible() {
    return this._visible;
  }

  /** Rebuild the reachable fans for the player and the enemy. */
  setStart(ship, enemy) {
    this.fan.setShip(ship);
    this.enemyFanOn = !!(enemy && enemy.alive);
    if (this.enemyFanOn) this.enemyFan.setShip(enemy);
    this.enemyFan.mesh.visible = this.enemyFanOn && !this.reveal;
  }

  /** Update the course ribbon, ghost and arcs for a command. */
  setPlan(pose, cmd, { worldPerPx = 1, reload, range = GUNS.range } = {}) {
    const end = poseAt(pose, cmd);
    this.endPose = end;

    // Sample the course by time; speed changes along it.
    const N = 90;
    const samples = [];
    const cum = [0];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * TURN_TIME;
      samples.push({ ...poseAt(pose, cmd, t), t });
      if (i > 0) cum.push(cum[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y));
    }
    this.samples = samples;
    const total = cum[N];
    const at = (dist) => {
      let i = 1;
      while (i < N && cum[i] < dist) i++;
      const span = cum[i] - cum[i - 1] || 1;
      const f = Math.max(0, Math.min(1, (dist - cum[i - 1]) / span));
      const a0 = samples[i - 1];
      const a1 = samples[i];
      return { x: a0.x + (a1.x - a0.x) * f, y: a0.y + (a1.y - a0.y) * f, heading: a0.heading + (a1.heading - a0.heading) * f };
    };

    // Dashed ribbon, ending behind the ghost.
    const width = Math.max(2.2, worldPerPx * 5);
    const stopAt = Math.max(0, total - 17);
    const dash = Math.max(5, worldPerPx * 14);
    const gap = dash * 0.6;
    const positions = [];
    const pushQuad = (a, b) => {
      const ax = -Math.sin(a.heading) * width / 2;
      const az = Math.cos(a.heading) * width / 2;
      const bx = -Math.sin(b.heading) * width / 2;
      const bz = Math.cos(b.heading) * width / 2;
      positions.push(
        a.x - ax, OVERLAY_Y, a.y - az, a.x + ax, OVERLAY_Y, a.y + az, b.x - bx, OVERLAY_Y, b.y - bz,
        b.x - bx, OVERLAY_Y, b.y - bz, a.x + ax, OVERLAY_Y, a.y + az, b.x + bx, OVERLAY_Y, b.y + bz,
      );
    };
    for (let d = 16; d < stopAt; d += dash + gap) {
      const d1 = Math.min(stopAt, d + dash);
      const steps = Math.max(1, Math.ceil((d1 - d) / 3));
      for (let k = 0; k < steps; k++) {
        pushQuad(at(d + ((d1 - d) * k) / steps), at(d + ((d1 - d) * (k + 1)) / steps));
      }
    }
    this.path.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.path.geometry = g;

    this.ghost.position.set(end.x, 0, end.y);
    this.ghost.rotation.y = -end.heading;

    this.ghostArcs.setRange(range);
    this.ghostArcs.setPose(end.x, end.y, end.heading);
    if (reload) this.ghostArcs.setReload(reload, 1);

    this.handleRadius = Math.max(22, worldPerPx * 38);
    this.handle.position.set(end.x, OVERLAY_Y, end.y);
    this.handleFill.position.copy(this.handle.position);

    this.markerRadius = Math.max(5, worldPerPx * 14);
    this.range = range;
    this.#placeMarkers();
  }

  /** Pose on the planned course at time t (interpolated from samples). */
  poseAtTime(t) {
    const s = this.samples;
    if (!s.length) return null;
    const f = Math.max(0, Math.min(1, t / TURN_TIME)) * (s.length - 1);
    const i = Math.min(s.length - 2, Math.floor(f));
    const k = f - i;
    const a = s[i];
    const b = s[i + 1];
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, heading: a.heading + (b.heading - a.heading) * k };
  }

  /** Predicted bearing times: {port: t|null, starboard: t|null} */
  setOrders(orders) {
    for (const side of SIDES) this.markers[side].time = orders[side];
    this.#placeMarkers();
  }

  #placeMarkers() {
    for (const side of SIDES) {
      const m = this.markers[side];
      const on = m.time != null && this.samples.length > 0 && !this.reveal;
      m.group.visible = on;
      m.arc.visible = on && this._visible;
      if (!on) { m.pose = null; continue; }
      const p = this.poseAtTime(m.time);
      m.pose = p;
      // Nudge the disc out toward its own side so port and starboard markers
      // at the same moment don't sit on top of each other.
      const s = side === 'starboard' ? 1 : -1;
      const off = this.markerRadius * 1.5;
      m.group.position.set(p.x - Math.sin(p.heading) * off * s, OVERLAY_Y, p.y + Math.cos(p.heading) * off * s);
      m.group.scale.setScalar(this.markerRadius);
      m.arc.setRange(this.range[side] ?? this.range);
      m.arc.setPose(p.x, p.y, p.heading);
      m.arc.setReload({ [side]: 1 }, 1);
    }
  }

  update(time) {
    const pulse = this.dragging === 'ghost' ? 1.12 : 1 + Math.sin(time * 4) * 0.06;
    const r = this.handleRadius * pulse;
    this.handle.scale.setScalar(r);
    this.handleFill.scale.setScalar(r);
    this.handle.material.opacity = this.dragging === 'ghost' ? 1 : 0.85;
    this.ghostMat.opacity = 0.42 + Math.sin(time * 3) * 0.06;
    for (const side of SIDES) {
      const m = this.markers[side];
      if (!m.group.visible) continue;
      m.group.scale.setScalar(this.markerRadius * (1 + Math.sin(time * 5) * 0.08));
    }
  }
}
