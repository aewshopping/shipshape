// Procedurally built low-poly sailing ship. Built facing +X with the
// waterline at y = 0. Returns the group plus references to animated parts.

import * as THREE from 'three';
import { GUNS, MASTS } from './config.js';

export const PALETTES = {
  player: {
    hull: 0x7a4a26,
    stripe: 0x2c8fe0,
    rail: 0xf3e6c4,
    deck: 0xd9b27a,
    sail: 0xfffaf0,
    sailTrim: 0x2c8fe0,
    flag: 0x2c8fe0,
  },
  enemy: {
    hull: 0x3b2a22,
    stripe: 0xd8352b,
    rail: 0x1c1512,
    deck: 0xa88458,
    sail: 0x3c3a44,
    sailTrim: 0xd8352b,
    flag: 0x111111,
  },
};

// Top-down hull outline (x forward, y to the side), half-beam 5.5.
function hullShape(scale = 1) {
  const s = new THREE.Shape();
  const p = (x, y) => [x * scale, y * scale];
  s.moveTo(...p(-16, -4.6));
  s.lineTo(...p(-14.5, -5.4));
  s.bezierCurveTo(...p(-6, -6), ...p(4, -6), ...p(9, -4.6));
  s.quadraticCurveTo(...p(14, -2.6), ...p(17.5, 0));
  s.quadraticCurveTo(...p(14, 2.6), ...p(9, 4.6));
  s.bezierCurveTo(...p(4, 6), ...p(-6, 6), ...p(-14.5, 5.4));
  s.lineTo(...p(-16, 4.6));
  s.lineTo(...p(-16, -4.6));
  return s;
}

/** Extrude a hull outline vertically from y0 to y1, tapering toward the keel. */
function extrudedHull(scale, y0, y1, taperBottom = 1) {
  const geo = new THREE.ExtrudeGeometry(hullShape(scale), {
    depth: y1 - y0,
    bevelEnabled: false,
    steps: 3,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2); // extrusion axis now points up
  geo.translate(0, y0, 0);
  if (taperBottom !== 1) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) - y0) / (y1 - y0); // 0 at keel, 1 at top
      const k = taperBottom + (1 - taperBottom) * Math.sqrt(t);
      pos.setZ(i, pos.getZ(i) * k);
      pos.setX(i, pos.getX(i) * (0.88 + 0.12 * Math.sqrt(t)));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

let deckTexture = null;
function getDeckTexture() {
  if (deckTexture) return deckTexture;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    g.fillStyle = 'rgba(70,40,10,0.35)';
    g.fillRect(0, y, 64, 1.5);
    g.fillStyle = `rgba(90,50,10,${0.04 + Math.random() * 0.06})`;
    g.fillRect(0, y + 1.5, 64, 6.5);
  }
  deckTexture = new THREE.CanvasTexture(c);
  deckTexture.wrapS = deckTexture.wrapT = THREE.RepeatWrapping;
  deckTexture.repeat.set(1 / 16, 1 / 6);
  deckTexture.colorSpace = THREE.SRGBColorSpace;
  return deckTexture;
}

function sailGeometry(width, height, billow) {
  const geo = new THREE.PlaneGeometry(width, height, 10, 6);
  geo.rotateY(Math.PI / 2); // plane now spans Z (width) and Y (height), facing +X
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i) / (width / 2);
    const y = pos.getY(i) / (height / 2);
    const belly = (1 - z * z) * (0.65 + 0.35 * (1 - y * y));
    pos.setX(i, belly * billow);
    // Narrower at the head than the foot, like a real square sail.
    pos.setZ(i, pos.getZ(i) * (0.88 + 0.12 * (1 - (y + 1) / 2)));
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildShipModel(team) {
  const pal = PALETTES[team];
  const root = new THREE.Group();
  const std = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...extra });

  const deckY = 3.4;

  // Hull: below-water copper, wooden sides, coloured wale, light rail.
  const hull = new THREE.Mesh(extrudedHull(1, -3.5, deckY, 0.45), std(pal.hull));
  root.add(hull);
  const stripe = new THREE.Mesh(extrudedHull(1.025, 1.2, 2.6, 1), std(pal.stripe, { roughness: 0.6 }));
  root.add(stripe);
  const rail = new THREE.Mesh(extrudedHull(1.035, deckY - 0.1, deckY + 0.9, 1), std(pal.rail, { roughness: 0.7 }));
  root.add(rail);

  const deckGeo = new THREE.ShapeGeometry(hullShape(0.93), 6);
  deckGeo.rotateX(-Math.PI / 2);
  const deck = new THREE.Mesh(deckGeo, std(pal.deck, { map: getDeckTexture() }));
  deck.position.y = deckY + 0.5;
  root.add(deck);

  // Raised quarterdeck and forecastle.
  const qd = new THREE.Mesh(new THREE.BoxGeometry(8, 1.6, 9.2), std(pal.deck));
  qd.position.set(-11.6, deckY + 1.1, 0);
  root.add(qd);
  const qdRail = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.7, 9.6), std(pal.rail));
  qdRail.position.set(-11.6, deckY + 1.6, 0);
  qdRail.scale.set(1, 1, 1);
  root.add(qdRail);
  const fc = new THREE.Mesh(new THREE.BoxGeometry(5, 1.2, 7.2), std(pal.deck));
  fc.position.set(10.5, deckY + 0.9, 0);
  root.add(fc);

  // Cannons poking out of each side.
  const gunMat = std(0x1a1a1a, { roughness: 0.5, metalness: 0.4 });
  const gunGeo = new THREE.CylinderGeometry(0.42, 0.5, 2.4, 8);
  gunGeo.rotateX(Math.PI / 2);
  const guns = []; // matches the deck plan: port 0-4 then starboard 0-4
  for (const side of [-1, 1]) {
    GUNS.xs.forEach((x) => {
      const g = new THREE.Mesh(gunGeo, gunMat);
      g.position.set(x, 2.1, side * 5.9);
      root.add(g);
      guns.push(g);
    });
  }

  // Masts, yards and sails.
  const woodMat = std(0x5b3a1e);
  const sailMat = std(pal.sail, { side: THREE.DoubleSide, roughness: 0.95 });
  const trimMat = std(pal.sailTrim, { side: THREE.DoubleSide, roughness: 0.95 });
  // Each mast is a group pivoting at the deck, so it can be shot away and fall.
  const masts = [];
  const mastSpecs = [
    { x: MASTS[0].x, h: 25, w: 13.5 },
    { x: MASTS[1].x, h: 29, w: 15.5 },
    { x: MASTS[2].x, h: 21, w: 11.5 },
  ];
  for (const m of mastSpecs) {
    const group = new THREE.Group();
    group.position.set(m.x, deckY, 0);
    root.add(group);
    const sails = [];
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, m.h, 7), woodMat);
    mast.position.set(0, m.h / 2, 0);
    group.add(mast);

    const tiers = [
      { y: m.h * 0.36, w: m.w, hgt: m.h * 0.3, mat: sailMat },
      { y: m.h * 0.68, w: m.w * 0.78, hgt: m.h * 0.25, mat: sailMat },
    ];
    tiers.forEach((t, idx) => {
      const sail = new THREE.Mesh(sailGeometry(t.w, t.hgt, 4.4 - idx * 0.9), t.mat);
      sail.position.set(0.6, t.y, 0);
      sail.rotation.z = -0.3; // leaning into the wind so the sails read from above
      group.add(sail);
      sails.push(sail);
      const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, t.w + 1.4, 6), woodMat);
      yard.rotation.x = Math.PI / 2;
      yard.position.set(0.3, t.y + t.hgt / 2, 0);
      group.add(yard);
    });

    // A coloured band across the top of each topsail.
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, m.w * 0.72), trimMat);
    band.position.set(0.9, m.h * 0.68 + m.h * 0.125 - 0.6, 0);
    band.rotation.z = -0.3;
    group.add(band);
    // The band belongs to the topsail just added; it goes when that sail goes.
    sails[sails.length - 1].userData.band = band;

    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.8, 0.6, 8), woodMat);
    top.position.set(0, m.h * 0.55, 0);
    group.add(top);
    masts.push({ group, sails, height: m.h });
  }

  // Bowsprit and jib.
  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 12, 6), woodMat);
  bowsprit.rotation.z = -Math.PI / 2 + 0.28;
  bowsprit.position.set(19.5, deckY + 2.4, 0);
  root.add(bowsprit);
  // The jib is set from the foremast, so it goes when the foremast does.
  const fx = mastSpecs[0].x;
  const jibGeo = new THREE.BufferGeometry();
  jibGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    25 - fx, 4, 0,
    8 - fx, 2, 0,
    8 - fx, 22, 0,
  ], 3));
  jibGeo.computeVertexNormals();
  const jib = new THREE.Mesh(jibGeo, sailMat);
  masts[0].group.add(jib);
  masts[0].sails.push(jib);

  // Flag at the main masthead (struck when she surrenders).
  const flagGeo = new THREE.PlaneGeometry(5, 3, 6, 1);
  flagGeo.translate(-2.5, 0, 0);
  const flag = new THREE.Mesh(flagGeo, std(pal.flag, { side: THREE.DoubleSide }));
  flag.position.set(0, mastSpecs[1].h + 1.2, 0);
  masts[1].group.add(flag);

  // Stern lanterns.
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffa630, emissiveIntensity: 0.8 });
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), lampMat);
    lamp.position.set(-15.8, deckY + 2.6, side * 3.5);
    root.add(lamp);
  }

  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });

  return { root, masts, guns, flag, deckY };
}

/** A translucent copy used to preview the planned end position. */
export function buildGhostModel(team) {
  const { root } = buildShipModel(team);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  root.traverse((o) => {
    if (o.isMesh) o.material = mat;
  });
  return { root, material: mat };
}
