// Bright stylised ocean: Gerstner-style waves displaced in the vertex shader,
// per-pixel analytic normals plus scrolling detail noise, foam on crests and
// drifting cloud shadows. The mesh follows the camera; waves are computed in
// world space so it never visibly slides.

import * as THREE from 'three';

// dirX, dirZ, amplitude, wavelength. Shared by the shader and waveHeight().
export const WAVES = [
  [1.0, 0.25, 1.15, 150],
  [0.7, 0.75, 0.75, 95],
  [-0.25, 1.0, 0.55, 70],
  [0.95, -0.45, 0.35, 44],
  [0.3, -1.0, 0.22, 31],
];
const GRAVITY = 9.8 * 3; // scaled so waves move at a pleasant pace

const waveData = WAVES.map(([dx, dz, amp, len]) => {
  const l = Math.hypot(dx, dz);
  const k = (Math.PI * 2) / len;
  return { dx: dx / l, dz: dz / l, amp, k, w: Math.sqrt(GRAVITY * k) };
});

/** Surface height at a world position (ignores horizontal displacement). */
export function waveHeight(x, z, t) {
  let h = 0;
  for (const w of waveData) h += w.amp * Math.sin(w.k * (w.dx * x + w.dz * z) - w.w * t);
  return h;
}

/** Surface slope (dh/dx, dh/dz) at a world position. */
export function waveSlope(x, z, t) {
  let sx = 0;
  let sz = 0;
  for (const w of waveData) {
    const c = w.amp * w.k * Math.cos(w.k * (w.dx * x + w.dz * z) - w.w * t);
    sx += c * w.dx;
    sz += c * w.dz;
  }
  return { x: sx, z: sz };
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec4 uWaves[${WAVES.length}];   // dirX, dirZ, amp, k
  uniform float uSpeeds[${WAVES.length}];
  uniform vec3 uCenter;
  varying vec3 vWorld;
  varying float vHeight;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    float distFade = 1.0 - smoothstep(900.0, 2600.0, length(world.xz - uCenter.xz));
    vec3 p = world.xyz;
    float h = 0.0;
    vec2 disp = vec2(0.0);
    for (int i = 0; i < ${WAVES.length}; i++) {
      vec4 w = uWaves[i];
      float ph = w.w * dot(w.xy, world.xz) - uSpeeds[i] * uTime;
      h += w.z * sin(ph);
      disp += w.xy * (w.z * 0.6) * cos(ph);
    }
    p.y += h * distFade;
    p.xz -= disp * distFade;
    vWorld = vec3(world.x, p.y, world.z);
    vHeight = h;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec4 uWaves[${WAVES.length}];
  uniform float uSpeeds[${WAVES.length}];
  uniform vec3 uSunDir;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uFogColor;
  uniform vec2 uFogRange;
  varying vec3 vWorld;
  varying float vHeight;

  float hash(vec2 p) {
    p = mod(p, 1024.0);
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = m * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }
  vec2 hash2(vec2 p) {
    p = mod(p, 512.0);
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
  }
  // Distance to the nearest cell border of an animated Voronoi pattern.
  float cellEdge(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = hash2(i + g);
        o = 0.5 + 0.42 * sin(t + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    }
    return sqrt(d2) - sqrt(d1);
  }
  // Small ripples: two scrolling noise layers, differentiated numerically.
  float ripple(vec2 p) {
    return noise(p * 0.09 + vec2(uTime * 0.05, uTime * 0.03)) * 0.6
         + noise(p * 0.17 - vec2(uTime * 0.04, -uTime * 0.06)) * 0.4;
  }

  void main() {
    vec2 xz = vWorld.xz;

    // Analytic slope of the big waves.
    vec2 slope = vec2(0.0);
    float crest = 0.0;
    for (int i = 0; i < ${WAVES.length}; i++) {
      vec4 w = uWaves[i];
      float ph = w.w * dot(w.xy, xz) - uSpeeds[i] * uTime;
      slope += w.xy * (w.z * w.w * cos(ph));
      crest += w.z * sin(ph);
    }
    float e = 1.0;
    float r0 = ripple(xz);
    vec2 rs = vec2(ripple(xz + vec2(e, 0.0)) - r0, ripple(xz + vec2(0.0, e)) - r0) / e;
    vec2 bigSlope = slope;
    slope = slope * 2.2 + rs * 1.4;
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    // A calmer normal for sun glints so glare stays as small sparkles.
    vec2 specSlope = bigSlope * 0.9 + rs * 0.5;
    vec3 ns = normalize(vec3(-specSlope.x, 1.0, -specSlope.y));

    vec3 V = normalize(cameraPosition - vWorld);
    float dist = length(cameraPosition - vWorld);
    float ndv = max(dot(n, V), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);

    // Body colour: turquoise on crests, deeper blue in troughs, large soft mottling.
    float mottle = fbm(xz * 0.003 + vec2(uTime * 0.004, 0.0));
    float hN = clamp(crest / 3.0 * 0.5 + 0.5, 0.0, 1.0);
    vec3 water = mix(uDeep, uShallow, clamp(hN * 0.8 + (mottle - 0.5) * 0.6 - 0.05, 0.0, 1.0));

    // Light: wrapped diffuse shows the wave shapes; sky reflection; sun glints.
    vec3 L = normalize(uSunDir);
    float diff = clamp(dot(n, L), 0.0, 1.0);
    vec3 col = water * (0.62 + 0.55 * diff);
    col = mix(col, uSky, clamp(fresnel * 0.8, 0.0, 1.0));
    vec3 H = normalize(L + V);
    float nh = max(dot(ns, H), 0.0);
    col += vec3(1.0, 0.96, 0.85) * pow(nh, 900.0) * 1.2;
    float sparkle = smoothstep(0.93, 0.98, noise(xz * 0.7 + vec2(uTime * 0.9, -uTime * 0.7)));
    col += vec3(1.0) * sparkle * pow(nh, 18.0) * 0.35;

    // Stylised foam: a faint web of soft, wobbly lines that drifts with the
    // waves, strongest on crests and in large lazy patches.
    vec2 warp = vec2(fbm(xz * 0.02 + uTime * 0.02), fbm(xz * 0.02 + vec2(5.2, 1.3) - uTime * 0.02)) - 0.5;
    vec2 fp = xz / 46.0 + warp * 1.1 + slope * 0.5 + vec2(uTime * 0.03, uTime * 0.015);
    float edge = cellEdge(fp, uTime * 0.6);
    float aa = fwidth(edge);
    float lines = 1.0 - smoothstep(0.015, 0.05 + aa, edge);
    float foamPatch = smoothstep(0.42, 0.75, fbm(xz * 0.004 + vec2(-uTime * 0.01, uTime * 0.007)));
    float foam = lines * (0.12 + 0.88 * foamPatch) * (0.35 + 0.65 * hN);
    col = mix(col, vec3(0.9, 0.98, 1.0), clamp(foam * 0.42, 0.0, 1.0));

    // Small, short-lived whitecaps scattered over the tops of the swell.
    float capNoise = noise(xz * 0.16 + vec2(uTime * 0.25, -uTime * 0.18));
    float cap = smoothstep(0.8, 0.97, hN) * smoothstep(0.8, 0.95, capNoise);
    col = mix(col, vec3(0.95, 0.99, 1.0), cap * 0.35);

    // Drifting cloud shadows.
    float cloud = fbm(xz * 0.0016 + vec2(uTime * 0.006, uTime * 0.003));
    col *= 1.0 - smoothstep(0.5, 0.78, cloud) * 0.2;

    // Distance fog toward the horizon colour.
    float fog = smoothstep(uFogRange.x, uFogRange.y, dist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createOcean({ sunDir, fogColor }) {
  // A grid that is dense near the middle and stretches out toward the horizon.
  const SEG = 200;
  const geo = new THREE.PlaneGeometry(2, 2, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const stretch = (a) => Math.sign(a) * (1100 * Math.abs(a) + 22000 * Math.abs(a) ** 6);
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, stretch(pos.getX(i)));
    pos.setZ(i, stretch(pos.getZ(i)));
  }
  geo.computeBoundingSphere();
  geo.boundingSphere.radius = 1e6;

  const uniforms = {
    uTime: { value: 0 },
    uWaves: { value: waveData.map((w) => new THREE.Vector4(w.dx, w.dz, w.amp, w.k)) },
    uSpeeds: { value: waveData.map((w) => w.w) },
    uCenter: { value: new THREE.Vector3() },
    uSunDir: { value: sunDir.clone() },
    uDeep: { value: new THREE.Color(0x075a8f) },
    uShallow: { value: new THREE.Color(0x17b4c4) },
    uSky: { value: new THREE.Color(0xa9dcff) },
    uFogColor: { value: fogColor.clone() },
    uFogRange: { value: new THREE.Vector2(1800, 5200) },
  };

  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  return {
    mesh,
    update(time, center) {
      uniforms.uTime.value = time;
      // Snap to a coarse grid so vertex sampling does not shimmer as we move.
      const snap = 40;
      mesh.position.set(Math.round(center.x / snap) * snap, 0, Math.round(center.z / snap) * snap);
      uniforms.uCenter.value.copy(center);
    },
  };
}
