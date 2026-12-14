// Lightweight CPU particle system drawn as GL points.

import * as THREE from 'three';

const vertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uScale;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(-mv.z, 1.0);
    vAlpha = aAlpha;
    vColor = aColor;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uSoft;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (1.0 - smoothstep(1.0 - uSoft, 1.0, d)) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
    #include <colorspace_fragment>
  }
`;

export class ParticleSystem {
  /**
   * @param {object} opts
   * @param {number} opts.capacity
   * @param {'normal'|'additive'} opts.blend
   * @param {boolean} opts.surface draw flat on the water under ships (no depth test)
   */
  constructor({ capacity = 1500, blend = 'normal', surface = false, soft = 0.6 } = {}) {
    this.capacity = capacity;
    this.count = 0;
    this.p = []; // particle records
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity);
    this.alphas = new Float32Array(capacity);
    this.colors = new Float32Array(capacity * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.uniforms = { uScale: { value: 500 }, uSoft: { value: soft } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      depthWrite: false,
    });
    if (surface) {
      // Kept in the opaque pass (drawn after the ocean, before ships) with
      // custom blending so ships always sit on top of their wakes.
      mat.transparent = false;
      mat.depthTest = false;
      mat.blending = THREE.CustomBlending;
      mat.blendSrc = THREE.SrcAlphaFactor;
      mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    } else {
      mat.transparent = true;
      mat.blending = blend === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending;
    }
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = surface ? 0 : 5;
    this.tmpColor = new THREE.Color();
  }

  setScale(pixelHeight, fovRad) {
    this.uniforms.uScale.value = pixelHeight / (2 * Math.tan(fovRad / 2));
  }

  /**
   * Spawn a particle. Sizes are in world units (diameter).
   */
  emit({
    x, y, z, vx = 0, vy = 0, vz = 0, life = 1, size = 2, endSize = size,
    color = 0xffffff, endColor = null, alpha = 1, endAlpha = 0, gravity = 0, drag = 0,
    fadeIn = 0,
  }) {
    if (this.p.length >= this.capacity) this.p.shift();
    const c0 = new THREE.Color(color);
    const c1 = endColor != null ? new THREE.Color(endColor) : c0;
    this.p.push({ x, y, z, vx, vy, vz, age: 0, life, size, endSize, c0, c1, alpha, endAlpha, gravity, drag, fadeIn });
  }

  update(dt) {
    const ps = this.p;
    let w = 0;
    for (let i = 0; i < ps.length; i++) {
      const q = ps[i];
      q.age += dt;
      if (q.age >= q.life) continue;
      const k = q.drag > 0 ? Math.exp(-q.drag * dt) : 1;
      q.vx *= k;
      q.vy *= k;
      q.vz *= k;
      q.vy -= q.gravity * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      ps[w++] = q;
    }
    ps.length = w;

    const n = Math.min(ps.length, this.capacity);
    for (let i = 0; i < n; i++) {
      const q = ps[i];
      const t = q.age / q.life;
      this.positions[i * 3] = q.x;
      this.positions[i * 3 + 1] = q.y;
      this.positions[i * 3 + 2] = q.z;
      this.sizes[i] = q.size + (q.endSize - q.size) * t;
      let a = q.alpha + (q.endAlpha - q.alpha) * t;
      if (q.fadeIn > 0 && q.age < q.fadeIn) a *= q.age / q.fadeIn;
      this.alphas[i] = a;
      this.tmpColor.copy(q.c0).lerp(q.c1, t);
      this.colors[i * 3] = this.tmpColor.r;
      this.colors[i * 3 + 1] = this.tmpColor.g;
      this.colors[i * 3 + 2] = this.tmpColor.b;
    }
    const geo = this.points.geometry;
    geo.setDrawRange(0, n);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
  }

  clear() {
    this.p.length = 0;
  }
}
