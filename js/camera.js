// Camera rig: looks straight down for play, can tilt toward a side-on view.
// Framing is expressed as a ground target and a distance; everything eases.

import * as THREE from 'three';
import { damp } from './util.js';

export const VIEWS = [
  { name: 'Top-down', pitch: 89.4 * Math.PI / 180, distScale: 1 },
  { name: 'Angled', pitch: 52 * Math.PI / 180, distScale: 0.92 },
  { name: 'Low', pitch: 24 * Math.PI / 180, distScale: 0.75 },
];

export class CameraRig {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(38, aspect, 5, 30000);
    this.target = new THREE.Vector3();
    this.goalTarget = new THREE.Vector3();
    this.distance = 500;
    this.goalDistance = 500;
    this.viewIndex = 0;
    this.pitch = VIEWS[0].pitch;
    this.shakeAmount = 0;
    this.shakeOffset = new THREE.Vector3();
    this.minDistance = 220;
    this.maxDistance = 1400;
  }

  get view() {
    return VIEWS[this.viewIndex];
  }

  cycleView() {
    this.viewIndex = (this.viewIndex + 1) % VIEWS.length;
    return this.view;
  }

  /**
   * Choose a target and distance so that the given ground-space box
   * ({minX,maxX,minZ,maxZ}) is visible with some screen padding.
   */
  frame(box, { immediate = false, padTop = 90, padBottom = 110, padSide = 20, padLeft = padSide, padRight = padSide, viewportH = 800 } = {}) {
    const cx = (box.minX + box.maxX) / 2;
    const cz = (box.minZ + box.maxZ) / 2;
    const halfW = (box.maxX - box.minX) / 2;
    const halfH = (box.maxZ - box.minZ) / 2;
    const tanV = Math.tan((this.camera.fov * Math.PI) / 360);
    const aspect = this.camera.aspect;
    // Fraction of the screen available once HUD padding is removed.
    const usableV = Math.max(0.4, 1 - (padTop + padBottom) / viewportH);
    const usableH = Math.max(0.45, 1 - (padLeft + padRight) / (viewportH * aspect));
    let d = Math.max(halfH / (tanV * usableV), halfW / (tanV * aspect * usableH));
    d = Math.min(this.maxDistance, Math.max(this.minDistance, d));
    // Shift so the box sits in the middle of the unpadded area.
    const worldPerPx = (2 * tanV * d) / viewportH;
    const shiftZ = ((padTop - padBottom) / 2) * worldPerPx;
    const shiftX = ((padLeft - padRight) / 2) * worldPerPx;
    this.goalTarget.set(cx - shiftX, 0, cz - shiftZ);
    this.goalDistance = d;
    if (immediate) {
      this.target.copy(this.goalTarget);
      this.distance = d;
    }
  }

  shake(amount) {
    this.shakeAmount = Math.min(6, this.shakeAmount + amount);
  }

  update(dt) {
    const k = damp(3.2, dt);
    this.target.lerp(this.goalTarget, k);
    this.distance += (this.goalDistance - this.distance) * k;
    this.pitch += (this.view.pitch - this.pitch) * damp(4, dt);

    this.shakeAmount *= Math.exp(-6 * dt);
    this.shakeOffset.set(
      (Math.random() - 0.5) * this.shakeAmount,
      0,
      (Math.random() - 0.5) * this.shakeAmount,
    );

    const d = this.distance * this.view.distScale;
    const c = this.camera;
    c.position.set(
      this.target.x,
      this.target.y + Math.sin(this.pitch) * d,
      this.target.z + Math.cos(this.pitch) * d,
    ).add(this.shakeOffset);
    c.up.set(0, 1, 0);
    c.lookAt(this.target.x + this.shakeOffset.x, 0, this.target.z + this.shakeOffset.z);
  }

  /** World units per screen pixel at the target (approximate, for UI sizing). */
  worldPerPixel(viewportH) {
    const tanV = Math.tan((this.camera.fov * Math.PI) / 360);
    return (2 * tanV * this.distance * this.view.distScale) / viewportH;
  }
}
