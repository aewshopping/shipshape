// Flat on-the-water planning graphics: reachable area, the planned course,
// the ghost ship at the end point and broadside firing arcs.

import * as THREE from 'three';
import { GUNS, SIDES, TURN_TIME } from './config.js';
import { commandFromUV, poseAt } from './movement.js';
import { buildGhostModel } from './shipModel.js';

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

/** Two broadside wedges that follow a ship and show reload state. */
export class ArcDisplay {
  constructor(scene, color, { baseOpacity = 0.2, renderOrder = 1 } = {}) {
    this.group = new THREE.Group();
    this.color = color;
    this.baseOpacity = baseOpacity;
    this.sides = {};
    for (const side of SIDES) {
      const centre = side === 'starboard' ? -Math.PI / 2 : Math.PI / 2;
      const start = centre - GUNS.arcHalf;
      const len = GUNS.arcHalf * 2;
      const fillGeo = new THREE.RingGeometry(4, GUNS.range, 24, 1, start, len);
      fillGeo.rotateX(-Math.PI / 2);
      const fill = new THREE.Mesh(fillGeo, surfaceMaterial(color, baseOpacity));
      fill.renderOrder = renderOrder;
      const edgeMat = surfaceMaterial(color, 0.75);
      const edge = new THREE.Mesh(new THREE.BufferGeometry(), edgeMat);
      edge.renderOrder = renderOrder;
      this.group.add(fill, edge);
      this.sides[side] = { fill, edge, start, len, lastFrac: -1 };
    }
    this.group.position.y = OVERLAY_Y;
    scene.add(this.group);
  }

  set visible(v) {
    this.group.visible = v;
  }

  setPose(x, z, heading) {
    this.group.position.set(x, OVERLAY_Y, z);
    this.group.rotation.y = -heading;
  }

  /** fracs: {port, starboard} reload fractions in [0,1]; 1 = loaded. */
  setReload(fracs, emphasis = 1) {
    for (const side of SIDES) {
      const s = this.sides[side];
      const f = Math.round(fracs[side] * 40) / 40;
      const loaded = f >= 1;
      s.fill.material.opacity = this.baseOpacity * emphasis * (loaded ? 1 : 0.35);
      s.edge.material.opacity = (loaded ? 0.85 : 0.55) * emphasis;
      if (f !== s.lastFrac) {
        s.lastFrac = f;
        s.edge.geometry.dispose();
        const len = Math.max(0.001, s.len * f);
        const g = new THREE.RingGeometry(GUNS.range - 3, GUNS.range, 24, 1, s.start + (s.len - len) / 2, len);
        g.rotateX(-Math.PI / 2);
        s.edge.geometry = g;
      }
    }
  }

  setOpacityScale(k) {
    for (const side of SIDES) {
      this.sides[side].fill.material.opacity *= k;
      this.sides[side].edge.material.opacity *= k;
    }
  }
}

/** Planning overlay for the player's ship. */
export class PlanOverlay {
  constructor(scene, team) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    // Reachable region: a grid of end points over (speed, turn).
    this.NU = 8;
    this.NV = 28;
    const verts = new Float32Array((this.NU + 1) * (this.NV + 1) * 3);
    const idx = [];
    for (let i = 0; i < this.NU; i++) {
      for (let j = 0; j < this.NV; j++) {
        const a = i * (this.NV + 1) + j;
        const b = a + 1;
        const c = a + (this.NV + 1);
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const fanGeo = new THREE.BufferGeometry();
    fanGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    fanGeo.setIndex(idx);
    this.fan = new THREE.Mesh(fanGeo, surfaceMaterial(0xffffff, 0.13));
    this.fan.renderOrder = 1;
    this.fan.frustumCulled = false;
    this.group.add(this.fan);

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

    // Arcs at the planned end point.
    this.ghostArcs = new ArcDisplay(scene, 0xffffff, { baseOpacity: 0.07, renderOrder: 1 });

    this.endPose = null;
    this.handleRadius = 24;
    this.dragging = false;
  }

  set visible(v) {
    this.group.visible = v;
    this.ghostArcs.visible = v;
  }

  get visible() {
    return this.group.visible;
  }

  /** Rebuild the reachable fan for a ship (depends on its speed and sails). */
  setStart(ship) {
    const pose = ship.pose;
    const pos = this.fan.geometry.attributes.position;
    for (let i = 0; i <= this.NU; i++) {
      for (let j = 0; j <= this.NV; j++) {
        const cmd = commandFromUV(i / this.NU, (j / this.NV) * 2 - 1, ship);
        const p = poseAt(pose, cmd);
        pos.setXYZ(i * (this.NV + 1) + j, p.x, OVERLAY_Y, p.y);
      }
    }
    pos.needsUpdate = true;
    this.fan.geometry.computeBoundingSphere();
  }

  /** Update the course ribbon, ghost and arcs for a command. */
  setPlan(pose, cmd, { worldPerPx = 1, reload } = {}) {
    const end = poseAt(pose, cmd);
    this.endPose = end;

    // Dashed ribbon along the course, ending behind the ghost. Speed changes
    // during the turn, so sample by time and measure distance as we go.
    const width = Math.max(2.2, worldPerPx * 5);
    const N = 90;
    const samples = [];
    const cum = [0];
    for (let i = 0; i <= N; i++) {
      samples.push(poseAt(pose, cmd, (i / N) * TURN_TIME));
      if (i > 0) cum.push(cum[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y));
    }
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
    const stopAt = Math.max(0, total - 17); // stop at the ghost's stern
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

    this.ghostArcs.setPose(end.x, end.y, end.heading);
    if (reload) this.ghostArcs.setReload(reload, 1);

    this.handleRadius = Math.max(22, worldPerPx * 38);
    this.handle.position.set(end.x, OVERLAY_Y, end.y);
    this.handleFill.position.copy(this.handle.position);
  }

  update(time) {
    const pulse = this.dragging ? 1.12 : 1 + Math.sin(time * 4) * 0.06;
    const r = this.handleRadius * pulse;
    this.handle.scale.setScalar(r);
    this.handleFill.scale.setScalar(r);
    this.handle.material.opacity = this.dragging ? 1 : 0.85;
    this.ghostMat.opacity = 0.42 + Math.sin(time * 3) * 0.06;
  }
}
