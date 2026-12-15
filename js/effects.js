// Turns combat events into particles, cannonball meshes and camera shake.

import * as THREE from 'three';
import { ParticleSystem } from './particles.js';
import { rand } from './util.js';

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.surface = new ParticleSystem({ capacity: 2500, surface: true, soft: 0.7 });
    this.air = new ParticleSystem({ capacity: 2000, soft: 0.75 });
    this.glow = new ParticleSystem({ capacity: 600, blend: 'additive', soft: 0.8 });
    this.debris = new ParticleSystem({ capacity: 600, soft: 0.25 });
    for (const s of [this.surface, this.air, this.glow, this.debris]) scene.add(s.points);

    this.ballGeo = new THREE.SphereGeometry(1.0, 10, 8);
    this.ballMat = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.35, metalness: 0.6 });
    this.ballMeshes = new Map();
    // Chain shot: two half-balls joined by a length of chain, so it reads as
    // one tumbling shot and not as two balls.
    this.chainGeo = new THREE.SphereGeometry(0.75, 8, 6);
    this.chainBarGeo = new THREE.CylinderGeometry(0.32, 0.32, 3.2, 6);
    this.chainBarGeo.rotateZ(Math.PI / 2);
    this.chainMat = new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.6, metalness: 0.5 });
    // Grape shot: a spray of small balls.
    this.grapeGeo = new THREE.SphereGeometry(0.42, 6, 5);
  }

  #makeChainShot() {
    const g = new THREE.Group();
    const a = new THREE.Mesh(this.chainGeo, this.ballMat);
    const b = new THREE.Mesh(this.chainGeo, this.ballMat);
    a.position.x = -1.6;
    b.position.x = 1.6;
    g.add(a, b, new THREE.Mesh(this.chainBarGeo, this.chainMat));
    return g;
  }

  setScale(pixelHeight, fov) {
    for (const s of [this.surface, this.air, this.glow, this.debris]) s.setScale(pixelHeight, fov);
  }

  muzzle(e) {
    const x = e.x + e.dirX * 1.5;
    const z = e.y + e.dirY * 1.5;
    const y = e.h;
    this.glow.emit({ x, y, z, life: 0.14, size: 9, endSize: 14, color: 0xfff1b0, endColor: 0xff8a20, alpha: 1, endAlpha: 0 });
    for (let i = 0; i < 6; i++) {
      const sp = rand(10, 26);
      this.air.emit({
        x, y, z,
        vx: e.dirX * sp + rand(-3, 3), vy: rand(1, 5), vz: e.dirY * sp + rand(-3, 3),
        life: rand(1.6, 2.6), size: rand(4, 6), endSize: rand(14, 22),
        color: 0xf6f2ea, endColor: 0xd8d6d2, alpha: 0.85, endAlpha: 0, drag: 1.6,
      });
    }
  }

  /** A musket going off at the rail: a little flash and a puff of smoke. */
  musket(e) {
    const x = e.x + e.dirX * 0.8;
    const z = e.y + e.dirY * 0.8;
    const y = 4.2;
    this.glow.emit({ x, y, z, life: 0.08, size: 2.5, endSize: 4, color: 0xfff1b0, endColor: 0xff8a20, alpha: 0.9, endAlpha: 0 });
    this.air.emit({
      x, y, z,
      vx: e.dirX * 6 + rand(-1, 1), vy: rand(0.5, 2), vz: e.dirY * 6 + rand(-1, 1),
      life: rand(1, 1.6), size: 1.5, endSize: rand(5, 7),
      color: 0xf6f2ea, endColor: 0xd8d6d2, alpha: 0.7, endAlpha: 0, drag: 1.8,
    });
  }

  /** A ball falling into the sea (`small` for a grape-shot ball). */
  splash(x, z, small = false) {
    if (small) {
      for (let i = 0; i < 4; i++) {
        this.air.emit({
          x, y: 0.4, z,
          vx: rand(-2, 2), vy: rand(8, 16), vz: rand(-2, 2),
          life: rand(0.5, 0.8), size: rand(1.2, 2), endSize: 2.5,
          color: 0xffffff, endColor: 0xc9f1ff, alpha: 0.9, endAlpha: 0.1, gravity: 50,
        });
      }
      return;
    }
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(2, 9);
      this.air.emit({
        x, y: 0.5, z,
        vx: Math.cos(a) * r, vy: rand(14, 30), vz: Math.sin(a) * r,
        life: rand(0.7, 1.1), size: rand(2, 3.4), endSize: rand(3, 5),
        color: 0xffffff, endColor: 0xc9f1ff, alpha: 0.95, endAlpha: 0.1, gravity: 50,
      });
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.surface.emit({
        x, y: 0.3, z,
        vx: Math.cos(a) * 7, vz: Math.sin(a) * 7,
        life: rand(1.2, 1.8), size: 4, endSize: 9,
        color: 0xffffff, alpha: 0.9, endAlpha: 0, drag: 1.4,
      });
    }
  }

  /** A ball striking a hull (`light` for a grape-shot ball: a spatter of splinters). */
  hit(e, light = false) {
    const x = e.x;
    const z = e.y;
    const y = Math.max(2.5, e.h);
    const sp = Math.hypot(e.vx, e.vy) || 1;
    const dx = e.vx / sp;
    const dz = e.vy / sp;
    if (light) {
      this.glow.emit({ x, y, z, life: 0.1, size: 3, endSize: 5, color: 0xffe08a, endColor: 0xff5a10, alpha: 0.9, endAlpha: 0 });
      for (let i = 0; i < 3; i++) {
        this.debris.emit({
          x, y, z,
          vx: dx * rand(4, 14) + rand(-6, 6), vy: rand(4, 12), vz: dz * rand(4, 14) + rand(-6, 6),
          life: rand(0.5, 0.9), size: rand(0.6, 1.1), endSize: 0.6,
          color: 0xc8995a, alpha: 1, endAlpha: 1, gravity: 45,
        });
      }
      return;
    }
    this.glow.emit({ x, y, z, life: 0.18, size: 10, endSize: 16, color: 0xffe08a, endColor: 0xff5a10, alpha: 1, endAlpha: 0 });
    for (let i = 0; i < 16; i++) {
      this.debris.emit({
        x, y, z,
        vx: dx * rand(5, 25) + rand(-12, 12), vy: rand(8, 26), vz: dz * rand(5, 25) + rand(-12, 12),
        life: rand(0.8, 1.4), size: rand(0.9, 1.8), endSize: 0.8,
        color: Math.random() < 0.5 ? 0x6b4423 : 0xc8995a, alpha: 1, endAlpha: 1, gravity: 45,
      });
    }
    for (let i = 0; i < 4; i++) {
      this.air.emit({
        x, y, z,
        vx: rand(-4, 4), vy: rand(4, 9), vz: rand(-4, 4),
        life: rand(1.2, 2), size: rand(4, 6), endSize: rand(12, 18),
        color: 0x5a524c, endColor: 0x9b958f, alpha: 0.7, endAlpha: 0, drag: 0.8,
      });
    }
  }

  /** Canvas and splinters of the yards drifting down from a hit in the rigging. */
  sailHit(e) {
    const x = e.x;
    const z = e.y;
    const y = e.h;
    const sp = Math.hypot(e.vx, e.vy) || 1;
    for (let i = 0; i < 12; i++) {
      this.debris.emit({
        x, y, z,
        vx: (e.vx / sp) * rand(4, 14) + rand(-6, 6), vy: rand(0, 8), vz: (e.vy / sp) * rand(4, 14) + rand(-6, 6),
        life: rand(1.4, 2.4), size: rand(1.4, 2.6), endSize: 1,
        color: e.ship.team === 'enemy' ? 0x4a4850 : 0xfff6e0, alpha: 1, endAlpha: 0.6, gravity: 9, drag: 1.4,
      });
    }
    for (let i = 0; i < 4; i++) {
      this.debris.emit({
        x, y, z,
        vx: rand(-8, 8), vy: rand(2, 10), vz: rand(-8, 8),
        life: rand(0.9, 1.3), size: rand(0.8, 1.2), endSize: 0.8,
        color: 0x6b4423, alpha: 1, endAlpha: 1, gravity: 40,
      });
    }
  }

  /** A prow driving into a hull: a big burst of timber and spray. */
  ram(e) {
    const hitLike = { x: e.x, y: e.y, h: 3, vx: 0, vy: 0 };
    this.hit(hitLike);
    this.hit(hitLike);
    this.splash(e.x, e.y);
  }

  sunk(x, z) {
    for (let i = 0; i < 3; i++) this.splash(x + rand(-10, 10), z + rand(-10, 10));
  }

  /** Mirror combat.balls as small black spheres. */
  syncBalls(balls) {
    const live = new Set();
    for (const b of balls) {
      live.add(b.id);
      let m = this.ballMeshes.get(b.id);
      if (!m) {
        m = b.ammo === 'chain' ? this.#makeChainShot()
          : new THREE.Mesh(b.ammo === 'grape' ? this.grapeGeo : this.ballGeo, this.ballMat);
        this.scene.add(m);
        this.ballMeshes.set(b.id, m);
      }
      m.position.set(b.x, b.h, b.y);
      if (b.ammo === 'chain') m.rotation.set(0.4, b.spin + b.t * 18, 0); // tumbling
    }
    for (const [id, m] of this.ballMeshes) {
      if (!live.has(id)) {
        this.scene.remove(m);
        this.ballMeshes.delete(id);
      }
    }
  }

  update(dt) {
    this.surface.update(dt);
    this.air.update(dt);
    this.glow.update(dt);
    this.debris.update(dt);
  }

  clear() {
    for (const s of [this.surface, this.air, this.glow, this.debris]) s.clear();
    this.syncBalls([]);
  }
}
