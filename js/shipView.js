// Visual representation of a Ship: bobbing on the waves, heeling in turns,
// recoiling from broadsides, trailing a wake, smoking when damaged, sinking.

import * as THREE from 'three';
import { buildShipModel } from './shipModel.js';
import { waveHeight, waveSlope } from './ocean.js';
import { rand } from './util.js';

export class ShipView {
  constructor(ship, scene) {
    this.ship = ship;
    const model = buildShipModel(ship.team);
    this.model = model;
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.tilt.add(model.root);
    this.root.add(this.tilt);
    scene.add(this.root);

    this.roll = 0;          // recoil roll offset (radians)
    this.tipsy = 0;         // 0-1: how drunkenly she's being handled (grog), eased in and out
    this.rollVel = 0;
    this.shudder = 0;
    this.sinkVisual = 0;    // seconds since sinking began (real time)
    this.wakeAcc = 0;
    this.smokeAcc = 0;
    this.gone = false;
    this.sinkSide = Math.random() < 0.5 ? -1 : 1;
    // Each mast's sails are shot away one by one, in a random order.
    this.masts = model.masts.map((m) => ({
      ...m,
      order: m.sails.slice().sort(() => Math.random() - 0.5),
      shown: -1,
      fall: 0,
    }));
  }

  /** Sails follow each mast's canvas; fallen masts topple over the side. */
  #updateRig(dt) {
    const board = this.ship.board;
    this.masts.forEach((mv, i) => {
      const m = board.masts[i];
      const n = mv.order.length;
      const show = m.cloth <= 0.001 ? 0 : Math.max(1, Math.ceil(m.cloth * n));
      if (show !== mv.shown) {
        mv.shown = show;
        mv.order.forEach((sail, k) => {
          sail.visible = k < show;
          if (sail.userData.band) sail.userData.band.visible = k < show;
        });
      }
      if (!m.up && mv.group.visible) {
        // Topples over the side, speeding up as it goes, then is cut away.
        mv.fall = Math.min(1, mv.fall + dt * (0.4 + mv.fall * 2.2));
        mv.group.rotation.set(m.fallSide * mv.fall * 1.5, 0, -mv.fall * 0.25);
        mv.group.position.y = this.model.deckY - mv.fall * 3;
        if (m.fallAge > 8) mv.group.visible = false;
      }
    });
    board.guns.forEach((g, i) => {
      this.model.guns[i].visible = g.working;
    });
    this.model.flag.visible = !this.ship.struck;
  }

  recoil(side) {
    // Firing to starboard pushes the masts toward port, and vice versa.
    this.rollVel += (side === 'starboard' ? -1 : 1) * 0.32;
  }

  hit() {
    this.shudder = Math.min(1, this.shudder + 0.5);
  }

  update(dt, time, moving, fx) {
    const s = this.ship;
    this.root.position.set(s.x, 0, s.y);
    this.root.rotation.y = -s.heading;

    const fx0 = Math.cos(s.heading);
    const fz0 = Math.sin(s.heading);
    const h = waveHeight(s.x, s.y, time) * 0.7;
    const slope = waveSlope(s.x, s.y, time);
    const along = slope.x * fx0 + slope.z * fz0;
    const across = slope.x * -fz0 + slope.z * fx0;

    // Recoil spring.
    this.rollVel += (-this.roll * 28 - this.rollVel * 4.5) * dt;
    this.roll += this.rollVel * dt;
    this.shudder *= Math.exp(-5 * dt);

    const heel = moving ? -s.turnRate * s.speed * 0.012 : 0;
    let pitch = Math.atan(along) * 0.55;
    let roll = -Math.atan(across) * 0.55 + heel + this.roll;

    // Grog: a drunken helmsman lets her wallow and yaw about her course.
    this.tipsy += ((s.drunk && !s.sinking ? 1 : 0) - this.tipsy) * (1 - Math.exp(-1.5 * dt));
    if (this.tipsy > 0.001) {
      const ph = time + s.id * 2.3;
      roll += this.tipsy * (Math.sin(ph * 1.1) * 0.09 + Math.sin(ph * 2.7) * 0.03);
      pitch += this.tipsy * Math.sin(ph * 0.8) * 0.03;
      this.root.rotation.y = -s.heading + this.tipsy * Math.sin(ph * 0.6) * 0.07;
    }
    let y = h - s.floodFrac * 1.6; // settling lower as the hold fills

    if (this.shudder > 0.01) {
      roll += (Math.random() - 0.5) * 0.08 * this.shudder;
      pitch += (Math.random() - 0.5) * 0.05 * this.shudder;
    }

    if (s.sinking) {
      this.sinkVisual += dt;
      const t = this.sinkVisual;
      y -= Math.pow(t, 1.6) * 2.2;
      roll += this.sinkSide * Math.min(0.85, t * 0.25);
      pitch += Math.min(0.35, t * 0.08);
      if (y < -60 && !this.gone) {
        this.gone = true;
        this.root.visible = false;
      }
    }

    this.tilt.position.y = y;
    this.tilt.rotation.set(roll, 0, pitch, 'YXZ');

    this.#updateRig(dt);

    // Flag flutter.
    const flag = this.model.flag;
    flag.rotation.y = Math.sin(time * 6 + s.id) * 0.25;

    if (fx && !this.gone) this.#emit(dt, time, moving, fx);
  }

  #emit(dt, time, moving, fx) {
    const s = this.ship;
    const c = Math.cos(s.heading);
    const sn = Math.sin(s.heading);
    const speed = moving ? s.speed : 0;

    // Wake: foam peeling off the bow and a trail from the stern.
    if (speed > 0.5 && !s.sinking) {
      this.wakeAcc += dt * (8 + speed * 0.9);
      while (this.wakeAcc >= 1) {
        this.wakeAcc -= 1;
        const sx = s.x - c * 15;
        const sz = s.y - sn * 15;
        fx.surface.emit({
          x: sx + rand(-1.5, 1.5), y: 0.3, z: sz + rand(-1.5, 1.5),
          vx: rand(-1, 1), vz: rand(-1, 1),
          life: rand(2.2, 3.2), size: rand(5, 7), endSize: rand(11, 15),
          color: 0xffffff, alpha: 0.55, endAlpha: 0,
        });
        for (const side of [-1, 1]) {
          const bx = s.x + c * 12 - sn * side * 4;
          const bz = s.y + sn * 12 + c * side * 4;
          const out = 3 + speed * 0.15;
          fx.surface.emit({
            x: bx, y: 0.3, z: bz,
            vx: -sn * side * out - c * 2, vz: c * side * out - sn * 2,
            life: rand(1.6, 2.4), size: rand(2.5, 3.5), endSize: rand(6, 8),
            color: 0xf4fcff, alpha: 0.85, endAlpha: 0, drag: 0.6,
          });
        }
      }
    }

    // Damage smoke and fire as she fills and loses her guns.
    const hurt = Math.max(s.floodFrac, 1 - s.board.workingGuns / s.board.guns.length);
    if (hurt > 0.4 || s.sinking) {
      const heavy = hurt > 0.7 || s.sinking;
      this.smokeAcc += dt * (heavy ? 14 : 5);
      while (this.smokeAcc >= 1) {
        this.smokeAcc -= 1;
        const off = rand(-10, 6);
        const px = s.x + c * off + rand(-2, 2);
        const pz = s.y + sn * off + rand(-2, 2);
        const py = this.tilt.position.y + 5;
        fx.air.emit({
          x: px, y: py, z: pz,
          vx: rand(-1.5, 1.5) - c * speed * 0.4, vy: rand(6, 10), vz: rand(-1.5, 1.5) - sn * speed * 0.4,
          life: rand(2, 3.4), size: rand(4, 6), endSize: rand(16, 24),
          color: heavy ? 0x3a3330 : 0x8f8a86, endColor: heavy ? 0x6c6460 : 0xc9c5c0,
          alpha: heavy ? 0.7 : 0.45, endAlpha: 0, drag: 0.3, fadeIn: 0.2,
        });
        if (heavy && Math.random() < 0.5) {
          fx.glow.emit({
            x: px, y: py, z: pz,
            vx: rand(-1, 1), vy: rand(4, 8), vz: rand(-1, 1),
            life: rand(0.4, 0.8), size: rand(3, 5), endSize: 1,
            color: 0xffb030, endColor: 0xff3000, alpha: 0.9, endAlpha: 0,
          });
        }
      }
    }

    // Bubbles and debris while going down.
    if (s.sinking && Math.random() < dt * 30) {
      fx.surface.emit({
        x: s.x + rand(-14, 14) * c, y: 0.3, z: s.y + rand(-14, 14) * sn,
        vx: rand(-3, 3), vz: rand(-3, 3),
        life: rand(1, 2), size: rand(3, 6), endSize: rand(10, 16),
        color: 0xffffff, alpha: 0.85, endAlpha: 0,
      });
    }
  }

  dispose(scene) {
    scene.remove(this.root);
    this.root.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
      }
    });
  }
}
