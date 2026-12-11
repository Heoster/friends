// The Godswood weirwood — Game of Thrones' "heart tree" of Winterfell:
// bone-white bark, crimson five-lobed leaves, a carved face that bleeds sap,
// and a black still pool, alone in paper-coloured mist.
//
// Built on standard three.js practice:
//   - one WebGLRenderer per canvas, resize driven by ResizeObserver (never
//     window-size math), pixel ratio capped per quality tier;
//   - merged BufferGeometry for the timber, InstancedMesh for every repeated
//     element (litter, falling leaves, moss) so the draw-call count stays flat;
//   - CanvasTexture for procedural surfaces, colour space set explicitly;
//   - a single delta-time render loop (capped ~60fps) that only runs while the
//     section is on screen, and a dispose() that tears down GPU resources;
//   - scene fog matched to the page's paper colour so the grove dissolves
//     into the background instead of ending at a hard edge.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getWind } from './wind';

export type GodswoodQuality = 'full' | 'mobile';
/** Rectangle of the snapshot (fractional source coords) that frames the tree. */
export type TreeCrop = { x: number; y: number; w: number; h: number };

type Options = {
  canvas: HTMLCanvasElement;
  /** The sticky section; pointer parallax and touch-drag orbit attach here. */
  root: HTMLElement;
  quality: GodswoodQuality;
  reducedMotion: boolean;
  /** Scroll progress 0..1 through the section — drives the full orbit. */
  getProgress: () => number;
};

export type Godswood = {
  setActive(active: boolean): void;
  setRotationEnabled(enabled: boolean): void;
  /** Horizontal drag impulse (Observer), in radians-ish units. */
  addSpin(delta: number): void;
  /** Render a fresh frame; returns a PNG data URL plus the adaptive crop
   *  that frames the tree for this device/orientation (selfie backdrop). */
  snapshot(): { url: string; crop: TreeCrop } | null;
  dispose(): void;
};

// Crimson weirwood palette — the same reds on canopy, litter and falling leaves.
const PALETTE = [0x812333, 0x9f2838, 0xb93542, 0xd34a4d, 0xe05c5b];
const GROUND_Y = -.12;
// Still black pool tucked into the roots (soil disc radius is 4.45).
const POOL = { x: -2.6, z: 1.5, radius: 1.5 };

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ————————————————————————————— textures ————————————————————————————— */

/** Bone-white weirwood bark: pale vertical grain, dark lenticel dashes, faint red flecks. */
function barkTexture(lowQuality = false) {
  const canvas = document.createElement('canvas');
  canvas.width = lowQuality ? 256 : 512; canvas.height = lowQuality ? 512 : 1024;
  const ctx = canvas.getContext('2d')!;
  const width = canvas.width; const height = canvas.height;
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, '#b7b0a0');
  gradient.addColorStop(.2, '#e9e2d2');
  gradient.addColorStop(.46, '#faf6ea');
  gradient.addColorStop(.72, '#ece5d4');
  gradient.addColorStop(1, '#aea795');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  const random = mulberry(61973);
  for (let i = 0; i < (lowQuality ? 210 : 430); i++) {
    const x = random() * width; const w = (lowQuality ? .35 : .4) + random() * (lowQuality ? 3 : 5); const alpha = .04 + random() * .2;
    // Cool grey grain with occasional warm red-brown flecks (sap-tinted bark).
    ctx.strokeStyle = random() > .42
      ? `rgba(96,92,82,${alpha})`
      : random() > .86 ? `rgba(154,74,64,${alpha * .8})` : `rgba(255,253,246,${alpha * .7})`;
    ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (random() - .5) * width * .06, height * .23, x + (random() - .5) * width * .04, height * .62, x + (random() - .5) * width * .08, height); ctx.stroke();
  }
  for (let i = 0; i < (lowQuality ? 14 : 28); i++) {
    const x = random() * width; const y = random() * height; const h = height * (.025 + random() * .16);
    ctx.strokeStyle = `rgba(58,52,44,${.08 + random() * .16})`; ctx.lineWidth = 1 + random() * (lowQuality ? 2 : 3);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (random() - .5) * 10, y + h); ctx.stroke();
  }
  for (let i = 0; i < (lowQuality ? 420 : 1500); i++) {
    const x = random() * width; const y = random() * height; const radius = .35 + random() * (lowQuality ? 1.1 : 1.8);
    ctx.fillStyle = random() > .52 ? `rgba(88,82,70,${.03 + random() * .08})` : `rgba(255,255,250,${.05 + random() * .12})`;
    ctx.beginPath(); ctx.ellipse(x, y, radius * 1.6, radius, random() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  const bumpCanvas = document.createElement('canvas'); bumpCanvas.width = canvas.width; bumpCanvas.height = canvas.height;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  bumpCtx.fillStyle = '#808080'; bumpCtx.fillRect(0, 0, width, height);
  for (let i = 0; i < (lowQuality ? 320 : 860); i++) {
    const x = random() * width; const lineWidth = .5 + random() * (lowQuality ? 2.5 : 4.5);
    bumpCtx.strokeStyle = random() > .48 ? `rgba(18,18,18,${.18 + random() * .42})` : `rgba(250,250,250,${.1 + random() * .3})`;
    bumpCtx.lineWidth = lineWidth; bumpCtx.beginPath(); bumpCtx.moveTo(x, 0);
    bumpCtx.bezierCurveTo(x + (random() - .5) * 26, height * .28, x + (random() - .5) * 34, height * .68, x + (random() - .5) * 20, height); bumpCtx.stroke();
  }
  for (let i = 0; i < (lowQuality ? 90 : 240); i++) {
    const x = random() * width; const y = random() * height; const length = 15 + random() * (lowQuality ? 90 : 180);
    bumpCtx.strokeStyle = random() > .5 ? 'rgba(20,20,20,.34)' : 'rgba(250,250,250,.2)';
    bumpCtx.lineWidth = .5 + random() * 1.8; bumpCtx.beginPath(); bumpCtx.moveTo(x, y);
    bumpCtx.lineTo(x + (random() - .5) * 8, Math.min(height, y + length)); bumpCtx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas); const bump = new THREE.CanvasTexture(bumpCanvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(2, 1);
  bump.colorSpace = THREE.NoColorSpace; bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(2, 1);
  return { color: texture, bump };
}

/** Damp dark godswood earth. */
function soilTexture() {
  const size = 512;
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const base = ctx.createRadialGradient(size * .46, size * .42, 12, size * .5, size * .5, size * .72);
  base.addColorStop(0, '#3a3128'); base.addColorStop(.62, '#2b241d'); base.addColorStop(1, '#1d1913');
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  const bumpCanvas = document.createElement('canvas'); bumpCanvas.width = bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d')!; bumpCtx.fillStyle = '#808080'; bumpCtx.fillRect(0, 0, size, size);
  const random = mulberry(29617);
  for (let i = 0; i < 4200; i++) {
    const x = random() * size; const y = random() * size; const radius = .45 + random() * 2.7; const alpha = .035 + random() * .14;
    const dark = random() > .48;
    ctx.fillStyle = dark ? `rgba(10,8,6,${alpha})` : `rgba(150,128,96,${alpha})`;
    ctx.beginPath(); ctx.ellipse(x, y, radius * (1.2 + random()), radius, random() * Math.PI, 0, Math.PI * 2); ctx.fill();
    bumpCtx.fillStyle = dark ? `rgba(20,20,20,${.08 + random() * .2})` : `rgba(244,244,244,${.08 + random() * .18})`;
    bumpCtx.beginPath(); bumpCtx.ellipse(x, y, radius * 1.4, radius, 0, 0, Math.PI * 2); bumpCtx.fill();
  }
  for (let i = 0; i < 70; i++) {
    const x = random() * size; const y = random() * size; const rx = 2 + random() * 5; const ry = 1 + random() * 2.5;
    ctx.fillStyle = `rgba(${random() > .5 ? '14,12,9' : '120,104,78'},${.08 + random() * .12})`;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, random() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  const color = new THREE.CanvasTexture(canvas); color.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bumpCanvas); bump.colorSpace = THREE.NoColorSpace;
  return { color, bump };
}

function soilGeometry() {
  const geometry = new THREE.CircleGeometry(4.45, 80);
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 1; i < positions.count; i++) {
    const x = positions.getX(i); const y = positions.getY(i); const angle = Math.atan2(y, x);
    const edge = .92 + Math.sin(angle * 3 + .4) * .035 + Math.sin(angle * 7 - .7) * .025 + Math.sin(angle * 11) * .012;
    positions.setXY(i, x * edge, y * edge);
  }
  positions.needsUpdate = true; geometry.computeVertexNormals(); return geometry;
}

/** The still black pool: near-black water with a single candle-gold glint. */
function poolTexture() {
  const size = 256;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const water = ctx.createRadialGradient(size * .48, size * .46, 8, size * .5, size * .5, size * .52);
  water.addColorStop(0, '#040605'); water.addColorStop(.72, '#0a0f0b'); water.addColorStop(1, '#141b14');
  ctx.fillStyle = water; ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); ctx.fill();
  const glint = ctx.createRadialGradient(size * .64, size * .36, 1, size * .64, size * .36, 26);
  glint.addColorStop(0, 'rgba(228,196,120,.85)'); glint.addColorStop(.4, 'rgba(196,161,93,.28)'); glint.addColorStop(1, 'rgba(196,161,93,0)');
  ctx.fillStyle = glint; ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function leafTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const base = ctx.createLinearGradient(38, 0, 94, 128);
  base.addColorStop(0, '#fff9ef'); base.addColorStop(.48, '#f7e8d6'); base.addColorStop(1, '#f2d7ca');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 128, 128);
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(95,39,40,.27)'; ctx.lineWidth = 1.15;
  ctx.beginPath(); ctx.moveTo(64, 124); ctx.bezierCurveTo(58, 88, 70, 45, 64, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,246,221,.86)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(64, 124); ctx.bezierCurveTo(58, 88, 70, 45, 64, 7); ctx.stroke();
  for (let y = 103; y > 20; y -= 12) {
    const centerX = 64 + Math.sin((y / 128) * Math.PI * 2) * 3;
    const span = (128 - y) * .31;
    for (const side of [-1, 1]) {
      ctx.strokeStyle = 'rgba(103,43,45,.20)'; ctx.lineWidth = .75;
      ctx.beginPath(); ctx.moveTo(centerX, y); ctx.quadraticCurveTo(centerX + side * span * .48, y - 7, centerX + side * span, y - 11); ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2; return texture;
}

/** Five-pointed, gently cupped heart-tree leaf. */
function leafGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(.09, .17, .12, .32);
  shape.quadraticCurveTo(.24, .25, .34, .25);
  shape.quadraticCurveTo(.29, .41, .25, .49);
  shape.quadraticCurveTo(.42, .46, .49, .51);
  shape.quadraticCurveTo(.37, .62, .25, .63);
  shape.quadraticCurveTo(.35, .78, .32, .84);
  shape.quadraticCurveTo(.15, .81, .08, .73);
  shape.quadraticCurveTo(.04, .93, 0, 1);
  shape.quadraticCurveTo(-.04, .93, -.08, .73);
  shape.quadraticCurveTo(-.15, .81, -.32, .84);
  shape.quadraticCurveTo(-.35, .78, -.25, .63);
  shape.quadraticCurveTo(-.37, .62, -.49, .51);
  shape.quadraticCurveTo(-.42, .46, -.25, .49);
  shape.quadraticCurveTo(-.29, .41, -.34, .25);
  shape.quadraticCurveTo(-.24, .25, -.12, .32);
  shape.quadraticCurveTo(-.09, .17, 0, 0);
  const geometry = new THREE.ShapeGeometry(shape, 5);
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  const colors: number[] = [];
  const paleVein = new THREE.Color(0xffc5ad);
  const leafRed = new THREE.Color(0xc84c55);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i); const y = positions.getY(i);
    positions.setZ(i, .035 * (1 - Math.abs(x) / .5) * Math.sin(Math.PI * y));
    const vein = Math.max(0, 1 - Math.abs(x) * 8) * .34;
    const color = leafRed.clone().lerp(paleVein, vein);
    colors.push(color.r, color.g, color.b);
  }
  positions.needsUpdate = true;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/* ————————————————————————————— geometry helpers ————————————————————————————— */

function taperedBranch(points: THREE.Vector3[], radiusStart: number, radiusEnd: number) {
  const curve = new THREE.CatmullRomCurve3(points);
  const radialSegments = 18; const tubularSegments = 22; const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = []; const uvs: number[] = []; const indices: number[] = [];
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments; const point = curve.getPointAt(t); const taper = Math.pow(1 - t, 1.18);
    const radius = radiusEnd + (radiusStart - radiusEnd) * taper;
    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments * Math.PI * 2;
      const normal = frames.normals[i].clone().multiplyScalar(Math.cos(v)).add(frames.binormals[i].clone().multiplyScalar(Math.sin(v)));
      const groove = 1 + .022 * Math.sin(v * 5 + t * 2.4) + .014 * Math.sin(v * 11 - t * 8) + .008 * Math.sin(v * 19 + t * 17) + .012 * Math.sin(v * 2 + t * 5.5);
      const irregularRadius = radius * groove;
      positions.push(point.x + normal.x * irregularRadius, point.y + normal.y * irregularRadius, point.z + normal.z * irregularRadius);
      uvs.push(j / radialSegments, t);
    }
  }
  for (let i = 0; i < tubularSegments; i++) for (let j = 0; j < radialSegments; j++) {
    const a = i * (radialSegments + 1) + j; const b = a + radialSegments + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

type LeafInstance = { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3; color: THREE.Color };

function addLeafCluster(center: THREE.Vector3, direction: THREE.Vector3, density: number, leaves: LeafInstance[], random: () => number) {
  const yAxis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < density; i++) {
    const spread = .17 + random() * .31;
    const position = center.clone().add(new THREE.Vector3((random() - .5) * spread * 2, (random() - .5) * spread * 1.65, (random() - .5) * spread * 2));
    const leafDirection = direction.clone().add(new THREE.Vector3((random() - .5) * 1.8, (random() - .5) * 1.25, (random() - .5) * 1.8)).normalize();
    const quaternion = new THREE.Quaternion().setFromUnitVectors(yAxis, leafDirection);
    quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - .5) * .9, (random() - .5) * 1.4, (random() - .5) * 1.1)));
    const size = .32 + random() * .27;
    const color = new THREE.Color(PALETTE[Math.floor(random() * PALETTE.length)]);
    leaves.push({ position, quaternion, scale: new THREE.Vector3(size * (.72 + random() * .42), size, .82 + random() * .68), color });
  }
}

function inPool(x: number, z: number, padding = .3) {
  const dx = x - POOL.x; const dz = z - POOL.z;
  return dx * dx + dz * dz < (POOL.radius + padding) * (POOL.radius + padding);
}

function makeLeafLitter(scene: THREE.Scene, geometry: THREE.BufferGeometry, lowQuality: boolean) {
  const count = lowQuality ? 48 : 110;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D(); let seed = 17531;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  let placed = 0;
  for (let i = 0; i < count && placed < count; i++) {
    const angle = random() * Math.PI * 2; const radius = .75 + Math.sqrt(random()) * 3.3; const size = .055 + random() * .11;
    const x = Math.cos(angle) * radius; const z = Math.sin(angle) * radius;
    if (inPool(x, z)) continue; // no leaves buried in the water's edge
    dummy.position.set(x, GROUND_Y - .015 + random() * .012, z);
    dummy.rotation.set(-Math.PI / 2 + (random() - .5) * .16, random() * Math.PI * 2, (random() - .5) * .15);
    dummy.scale.set(size * 1.2, size, .025); dummy.updateMatrix(); mesh.setMatrixAt(placed, dummy.matrix);
    mesh.setColorAt(placed, new THREE.Color(PALETTE[Math.floor(random() * PALETTE.length)]).multiplyScalar(.46 + random() * .42));
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  return { dispose() { mesh.removeFromParent(); material.dispose(); } };
}

/* —————————————————— wind-driven falling leaves —————————————————— */

function makeFallingLeaves(scene: THREE.Scene, geometry: THREE.BufferGeometry, lowQuality: boolean) {
  const count = lowQuality ? 48 : 110;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .85 });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();

  type FallingLeaf = {
    pos: THREE.Vector3; vel: THREE.Vector3;
    rot: THREE.Euler; spin: THREE.Vector3;
    phase: number; scale: number; landed: boolean; timer: number;
  };
  const leaves: FallingLeaf[] = [];
  const random = mulberry(48271);
  const spawn = (leaf: FallingLeaf, fromTop: boolean) => {
    // Start inside the crown ellipsoid (or just above it for a fresh drop).
    const u = random() * Math.PI * 2; const v = Math.acos(2 * random() - 1); const r = .35 + Math.cbrt(random()) * .65;
    leaf.pos.set(
      Math.sin(v) * Math.cos(u) * 5.6 * r,
      (fromTop ? 8.6 : 6.05) + Math.cos(v) * 2.8 * r * (fromTop ? .4 : 1),
      Math.sin(v) * Math.sin(u) * 4.6 * r,
    );
    // Keep crown spawns out of the trunk's volume on the lower half.
    if (leaf.pos.y < 6.2) {
      const horizontal = Math.hypot(leaf.pos.x, leaf.pos.z);
      if (horizontal < 1) {
        const push = (1 + random() * .5) / Math.max(horizontal, .0001);
        leaf.pos.x *= push; leaf.pos.z *= push;
      }
    }
    leaf.vel.set((random() - .5) * .3, -.1 - random() * .3, (random() - .5) * .3);
    leaf.rot.set(random() * Math.PI * 2, random() * Math.PI * 2, random() * Math.PI * 2);
    leaf.spin.set((random() - .5) * 3.4, (random() - .5) * 3.4, (random() - .5) * 2.6);
    leaf.phase = random() * Math.PI * 2;
    leaf.scale = .16 + random() * .17;
    leaf.landed = false; leaf.timer = 0;
  };
  for (let i = 0; i < count; i++) {
    const leaf: FallingLeaf = {
      pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(),
      phase: 0, scale: .2, landed: false, timer: 0,
    };
    spawn(leaf, false);
    if (i % 3 === 0) { // a third start already resting on the floor
      leaf.pos.y = GROUND_Y; leaf.landed = true; leaf.timer = 6 + random() * 9;
      leaf.rot.set(-Math.PI / 2 + (random() - .5) * .3, random() * Math.PI * 2, (random() - .5) * .3);
    }
    leaves.push(leaf);
    // Publish an initial matrix so a static first paint (reduced motion,
    // paused rotation) shows real leaves instead of a pile at the origin.
    dummy.position.copy(leaf.pos); dummy.rotation.copy(leaf.rot); dummy.scale.setScalar(leaf.scale);
    dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, new THREE.Color(PALETTE[Math.floor(random() * PALETTE.length)]).multiplyScalar(.55 + random() * .45));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);

  const update = (dt: number, time: number, wind: { dir: 1 | -1; strength: number }, motion: boolean) => {
    if (!motion) return;
    for (let i = 0; i < leaves.length; i++) {
      const leaf = leaves[i];
      if (leaf.landed) {
        // A hard gust skitters resting leaves across the floor again.
        if (wind.strength > .8 && Math.random() < dt * 1.1) {
          leaf.landed = false;
          leaf.vel.set(wind.dir * (.9 + Math.random() * .9), .5 + Math.random() * .5, (Math.random() - .5) * .6);
        } else {
          leaf.timer -= dt;
          if (leaf.timer <= 0) spawn(leaf, true);
        }
      } else {
        const flutter = Math.sin(time * 2.4 + leaf.phase);
        // Gravity with leaf-shaped terminal velocity, wind push, air drag.
        leaf.vel.y += (-.62 - leaf.vel.y) * Math.min(1, dt * 1.7);
        leaf.vel.x += (wind.dir * wind.strength * 1.7 + flutter * .38 - leaf.vel.x * .85) * dt;
        leaf.vel.z += (Math.cos(time * 1.9 + leaf.phase) * .32 - leaf.vel.z * .85) * dt;
        leaf.pos.addScaledVector(leaf.vel, dt);
        leaf.rot.x += (leaf.spin.x + flutter * 1.4) * dt;
        leaf.rot.y += leaf.spin.y * dt;
        leaf.rot.z += (leaf.spin.z + flutter) * dt;
        if (leaf.pos.y <= GROUND_Y && leaf.vel.y < 0) {
          leaf.pos.y = GROUND_Y;
          leaf.landed = true; leaf.timer = 6 + Math.random() * 9;
          leaf.vel.set(0, 0, 0);
          leaf.rot.set(-Math.PI / 2 + (Math.random() - .5) * .3, Math.random() * Math.PI * 2, (Math.random() - .5) * .3);
        }
      }
      // Resting leaves shrink out just before respawning from the crown.
      const fade = leaf.landed && leaf.timer < 1.4 ? Math.max(.02, leaf.timer / 1.4) : 1;
      dummy.position.copy(leaf.pos);
      dummy.rotation.copy(leaf.rot);
      dummy.scale.setScalar(leaf.scale * fade);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { update, dispose() { mesh.removeFromParent(); material.dispose(); } };
}

/* ————————————————————— the weirwood itself ————————————————————— */

function makeTree(leafGeo: THREE.BufferGeometry, lowQuality: boolean) {
  const barkMaps = barkTexture(lowQuality);
  const bark = barkMaps.color; const barkBump = barkMaps.bump;
  const barkMaterial = new THREE.MeshStandardMaterial({ map: bark, bumpMap: barkBump, roughnessMap: barkBump, bumpScale: lowQuality ? .22 : .34, color: 0xffffff, roughness: .94 });
  const treeRig = new THREE.Group(); // whole tree: orbit, wind lean, gust shake
  const wood = new THREE.Group(); treeRig.add(wood);
  const canopy = new THREE.Group(); treeRig.add(canopy);
  const timberParts: THREE.BufferGeometry[] = [];
  const leaves: LeafInstance[] = []; let seed = 334459;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  const trunkPoints = [new THREE.Vector3(0, .12, 0), new THREE.Vector3(-.2, 1.8, .08), new THREE.Vector3(.2, 3.8, -.1), new THREE.Vector3(-.16, 5.7, .14), new THREE.Vector3(.18, 7.45, -.03), new THREE.Vector3(0, 8.5, -.08)];
  timberParts.push(taperedBranch(trunkPoints, .88, .075));

  // Buttress roots gripping the soil.
  for (let i = 0; i < 10; i++) {
    const angle = i / 10 * Math.PI * 2 + (random() - .5) * .3; const dir = new THREE.Vector3(Math.cos(angle), -.12 - random() * .1, Math.sin(angle)).normalize();
    const reach = 1.45 + random() * 1.25;
    const points = [new THREE.Vector3(0, .34, 0), new THREE.Vector3(dir.x * .62, .18, dir.z * .62), new THREE.Vector3(dir.x * reach * .72, -.02, dir.z * reach * .72), new THREE.Vector3(dir.x * reach, -.13, dir.z * reach)];
    timberParts.push(taperedBranch(points, .36, .028));
  }

  type CrownNode = { position: THREE.Vector3; direction: THREE.Vector3; parent: number; children: number[]; depth: number };
  const nodes: CrownNode[] = [];
  const scaffold = [
    { y: 2.75, angle: 212, length: 2.65 }, { y: 3.15, angle: 326, length: 2.35 },
    { y: 3.25, angle: 275, length: 2.25 }, { y: 3.55, angle: 148, length: 2.7 },
    { y: 3.95, angle: 34, length: 2.35 }, { y: 4.15, angle: 205, length: 2.4 },
    { y: 4.35, angle: 264, length: 2.65 }, { y: 4.72, angle: 78, length: 2.2 },
    { y: 5.05, angle: 110, length: 2.1 }, { y: 5.75, angle: 292, length: 1.75 },
  ];
  scaffold.forEach(limb => {
    const angle = limb.angle * Math.PI / 180 + (random() - .5) * .24;
    const direction = new THREE.Vector3(Math.cos(angle) * .9, .2 + random() * .34, Math.sin(angle) * .84).normalize();
    const start = new THREE.Vector3(.08 * Math.sin(limb.y), limb.y, .03 * Math.sin(limb.y * 1.4));
    const length = limb.length * (.82 + random() * .36);
    const bend = new THREE.Vector3((random() - .5) * .38, random() * .22, (random() - .5) * .38);
    const mid = start.clone().addScaledVector(direction, length * .52).add(bend);
    const end = start.clone().addScaledVector(direction, length).add(bend.multiplyScalar(.72));
    timberParts.push(taperedBranch([start, mid, end], .31 + random() * .09, .105 + random() * .045));
    nodes.push({ position: end, direction, parent: -1, children: [], depth: 0 });
  });
  const leaderStart = new THREE.Vector3(-.08, 5.7, .1);
  const leaderDirection = new THREE.Vector3(.04, 1, .02).normalize();
  const leaderEnd = leaderStart.clone().addScaledVector(leaderDirection, 1.75);
  timberParts.push(taperedBranch([leaderStart, leaderStart.clone().lerp(leaderEnd, .5), leaderEnd], .19, .105));
  nodes.push({ position: leaderEnd, direction: leaderDirection, parent: -1, children: [], depth: 0 });

  // Space-colonization crown growth (Arun & van Loon / classic algorithm):
  // attraction points seed an envelope, branches grow toward the nearest ones
  // until they are killed, then finer surface points add the outer twigs.
  const crown = { x: 6.2, y: 6.05, z: 5.05, halfHeight: 2.95 };
  const sampleCrownPoint = (surfaceBias: number) => {
    const vertical = random() * 2 - 1; const azimuth = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - vertical * vertical);
    const shell = random() < surfaceBias ? .7 + random() * .3 : Math.cbrt(random());
    return new THREE.Vector3(
      Math.cos(azimuth) * ring * crown.x * shell,
      crown.y + vertical * crown.halfHeight * shell,
      Math.sin(azimuth) * ring * crown.z * shell,
    );
  };
  const makeAttractionPoints = (count: number, surfaceBias: number, minSpacing: number) => {
    const points: THREE.Vector3[] = []; const minSpacingSq = minSpacing * minSpacing;
    for (let i = 0; i < count; i++) {
      let accepted: THREE.Vector3 | undefined;
      for (let attempt = 0; attempt < 48 && !accepted; attempt++) {
        const point = sampleCrownPoint(surfaceBias);
        const inside = (point.x / crown.x) ** 2 + ((point.y - crown.y) / crown.halfHeight) ** 2 + (point.z / crown.z) ** 2 <= 1;
        if (!inside || point.y < 3.15) continue;
        if (points.every(other => other.distanceToSquared(point) >= minSpacingSq)) accepted = point;
      }
      if (accepted) points.push(accepted);
    }
    return points;
  };
  const attractionPoints = makeAttractionPoints(lowQuality ? 190 : 360, .62, lowQuality ? .29 : .25);
  const fineAttractionPoints = makeAttractionPoints(lowQuality ? 145 : 280, 1, lowQuality ? .18 : .16);
  const coarseIterations = 16;
  const totalIterations = 34;
  const nodeLimit = lowQuality ? 760 : 1360;
  let remaining = attractionPoints;
  for (let iteration = 0; iteration < totalIterations && nodes.length < nodeLimit; iteration++) {
    const finePhase = iteration >= coarseIterations;
    if (iteration === coarseIterations) remaining.push(...fineAttractionPoints);
    if (!remaining.length) { if (finePhase) break; else continue; }
    const influenceRadius = finePhase ? (lowQuality ? 1.35 : 1.55) : (lowQuality ? 2.35 : 2.65);
    const killDistance = finePhase ? (lowQuality ? .2 : .22) : (lowQuality ? .36 : .4);
    const killDistanceSq = killDistance * killDistance;
    const segmentLength = finePhase ? (lowQuality ? .17 : .19) : (lowQuality ? .31 : .34);
    const pulls = nodes.map(() => ({ direction: new THREE.Vector3(), count: 0 }));
    const nextRemaining: THREE.Vector3[] = [];
    for (const point of remaining) {
      let nearest = -1; let nearestDistanceSq = influenceRadius * influenceRadius;
      for (let i = 0; i < nodes.length; i++) {
        const distanceSq = nodes[i].position.distanceToSquared(point);
        if (distanceSq < nearestDistanceSq) { nearestDistanceSq = distanceSq; nearest = i; }
      }
      if (nearest < 0) { nextRemaining.push(point); continue; }
      if (nearestDistanceSq <= killDistanceSq) continue;
      pulls[nearest].direction.add(point.clone().sub(nodes[nearest].position).normalize());
      pulls[nearest].count++;
    }
    remaining = nextRemaining;
    const grown: CrownNode[] = [];
    for (let i = 0; i < pulls.length && nodes.length + grown.length < nodeLimit; i++) {
      const pull = pulls[i]; if (!pull.count) continue;
      const parent = nodes[i];
      const radial = Math.hypot(parent.position.x, parent.position.z);
      const tropism = new THREE.Vector3(0, .09 - Math.max(0, radial - 2.4) * .018, 0);
      const direction = pull.direction.normalize().add(tropism).addScaledVector(parent.direction, .18).normalize();
      const bend = new THREE.Vector3((random() - .5) * (finePhase ? .035 : .055), (random() - .5) * .025, (random() - .5) * (finePhase ? .035 : .055));
      const position = parent.position.clone().addScaledVector(direction, segmentLength * (.82 + random() * .36)).add(bend);
      let overlaps = false;
      for (let j = 0; j < nodes.length; j++) {
        if (j === i || j === parent.parent) continue;
        if (nodes[j].position.distanceToSquared(position) < .15 * .15) { overlaps = true; break; }
      }
      if (overlaps) continue;
      const childIndex = nodes.length + grown.length;
      parent.children.push(childIndex);
      grown.push({ position, direction, parent: i, children: [], depth: parent.depth + 1 });
    }
    if (!grown.length) { if (finePhase) break; else continue; }
    nodes.push(...grown);
  }

  // Pipe-model taper: thick limbs carry more terminal shoots.
  const descendantTips = nodes.map(() => 0);
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (!nodes[i].children.length) descendantTips[i] = 1;
    if (nodes[i].parent >= 0) descendantTips[nodes[i].parent] += descendantTips[i];
  }
  nodes.forEach((node, index) => {
    if (node.parent >= 0) {
      const parent = nodes[node.parent]; const toward = node.position.clone().sub(parent.position).normalize();
      const lateral = new THREE.Vector3(-toward.z, 0, toward.x).normalize();
      const mid = parent.position.clone().lerp(node.position, .52)
        .addScaledVector(lateral, (random() - .5) * .045)
        .add(new THREE.Vector3(0, (random() - .5) * .025, 0));
      const childRadius = Math.min(.22, .021 * Math.sqrt(descendantTips[index]) + .009);
      const parentRadius = Math.min(.28, .021 * Math.sqrt(descendantTips[node.parent]) + .009);
      timberParts.push(taperedBranch([parent.position, mid, node.position], Math.min(parentRadius, childRadius * 1.55), childRadius));
    }
    if (!node.children.length) addLeafCluster(node.position, node.direction, lowQuality ? 18 : 30, leaves, random);
    else if (node.depth > 2 && node.depth % 3 === 0) addLeafCluster(node.position, node.direction, lowQuality ? 1 : 2, leaves, random);
  });
  const mergedTimber = mergeGeometries(timberParts, false);
  if (mergedTimber) {
    timberParts.forEach(geometry => geometry.dispose());
    const timber = new THREE.Mesh(mergedTimber, barkMaterial); wood.add(timber);
  } else {
    timberParts.forEach(geometry => { const part = new THREE.Mesh(geometry, barkMaterial); wood.add(part); });
  }

  /* The bleeding face of the heart tree: hollow eyes and mouth, knotted brows,
     a broad nose, and red sap tears running down the pale bole. */
  const carvedFace = new THREE.Group();
  const hollowMaterial = new THREE.MeshStandardMaterial({ color: 0x17110f, roughness: 1 });
  const innerRidgeMaterial = new THREE.MeshStandardMaterial({ color: 0x8d8577, roughness: .96 });
  const sapMaterial = new THREE.MeshStandardMaterial({ color: 0x9c1728, roughness: .42, emissive: 0x2c050b, emissiveIntensity: .7 });
  const eyeShape = new THREE.SphereGeometry(1, 20, 12);
  const faceTube = (points: THREE.Vector3[], radius: number, material: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8, false), material);
    carvedFace.add(mesh); return mesh;
  };
  for (const side of [-1, 1]) {
    const hollow = new THREE.Mesh(eyeShape, hollowMaterial);
    hollow.position.set(side * .145, 6.61 + (side > 0 ? .018 : -.012), .205); hollow.rotation.z = side * .045; hollow.scale.set(side > 0 ? .106 : .112, .078, .038); carvedFace.add(hollow);
    faceTube([
      new THREE.Vector3(side * .27, 6.72, .14), new THREE.Vector3(side * .17, 6.77, .215),
      new THREE.Vector3(side * .07, 6.735, .225), new THREE.Vector3(side * .025, 6.70, .22),
    ], .034, barkMaterial);
    faceTube([
      new THREE.Vector3(side * .27, 6.54, .15), new THREE.Vector3(side * .22, 6.47, .205),
      new THREE.Vector3(side * .12, 6.45, .22),
    ], .018, innerRidgeMaterial);
    const sapTear = new THREE.Mesh(eyeShape, sapMaterial);
    sapTear.position.set(side * .205, 6.50, .235); sapTear.scale.set(.018, .048, .014); carvedFace.add(sapTear);
    // Long sap streaks bleeding from each eye down the trunk.
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(.05, 1.15), sapMaterial);
    streak.position.set(side * .207, 5.86, .238); streak.rotation.x = -.05;
    carvedFace.add(streak);
    const streakThin = new THREE.Mesh(new THREE.PlaneGeometry(.026, .7), sapMaterial);
    streakThin.position.set(side * .243, 6.1, .225); streakThin.rotation.z = side * .06;
    carvedFace.add(streakThin);
  }
  for (const side of [-1, 1]) {
    faceTube([
      new THREE.Vector3(side * .29, 6.97, .14), new THREE.Vector3(side * .31, 6.77, .19),
      new THREE.Vector3(side * .30, 6.52, .21), new THREE.Vector3(side * .33, 6.27, .17),
      new THREE.Vector3(side * .30, 6.06, .15),
    ], .014, barkMaterial);
  }
  faceTube([
    new THREE.Vector3(0, 6.70, .215), new THREE.Vector3(-.012, 6.52, .245),
    new THREE.Vector3(.015, 6.36, .275), new THREE.Vector3(0, 6.31, .28),
  ], .038, barkMaterial);
  const noseTip = new THREE.Mesh(eyeShape, barkMaterial);
  noseTip.position.set(0, 6.32, .285); noseTip.scale.set(.064, .042, .03); carvedFace.add(noseTip);
  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(eyeShape, hollowMaterial);
    nostril.position.set(side * .045, 6.285, .317); nostril.scale.set(.022, .014, .012); carvedFace.add(nostril);
  }
  const mouth = new THREE.Mesh(eyeShape, hollowMaterial);
  mouth.position.set(0, 6.14, .228); mouth.scale.set(.17, .046, .026); carvedFace.add(mouth);
  faceTube([
    new THREE.Vector3(-.19, 6.18, .19), new THREE.Vector3(-.10, 6.115, .25),
    new THREE.Vector3(0, 6.10, .26), new THREE.Vector3(.10, 6.115, .25),
    new THREE.Vector3(.19, 6.18, .19),
  ], .023, barkMaterial);
  faceTube([
    new THREE.Vector3(-.16, 6.06, .20), new THREE.Vector3(0, 6.025, .24),
    new THREE.Vector3(.16, 6.06, .20),
  ], .017, innerRidgeMaterial);
  carvedFace.traverse(object => { if (object instanceof THREE.Mesh) object.receiveShadow = true; });
  carvedFace.position.set(.09, -3.25, .31);
  wood.add(carvedFace);
  eyeShape.dispose();

  const mossGeometry = new THREE.SphereGeometry(1, 10, 7);
  const mossMaterial = new THREE.MeshStandardMaterial({ color: 0x35452f, roughness: 1 });
  const moss = new THREE.InstancedMesh(mossGeometry, mossMaterial, lowQuality ? 22 : 48);
  const mossDummy = new THREE.Object3D(); let mossSeed = 8127;
  const mossRandom = () => { mossSeed = (mossSeed * 16807) % 2147483647; return (mossSeed - 1) / 2147483646; };
  for (let i = 0; i < moss.count; i++) {
    const angle = mossRandom() * Math.PI * 2; const radius = .62 + mossRandom() * 1.48; const size = .065 + mossRandom() * .1;
    mossDummy.position.set(Math.cos(angle) * radius, -.025 + mossRandom() * .06, Math.sin(angle) * radius);
    if (inPool(mossDummy.position.x, mossDummy.position.z, .1)) continue;
    mossDummy.scale.set(size * 2, size * .38, size * 1.35); mossDummy.rotation.y = angle; mossDummy.updateMatrix(); moss.setMatrixAt(i, mossDummy.matrix);
    moss.setColorAt(i, new THREE.Color().setHSL(.23 + mossRandom() * .1, .18 + mossRandom() * .19, .1 + mossRandom() * .1));
  }
  moss.instanceMatrix.needsUpdate = true; if (moss.instanceColor) moss.instanceColor.needsUpdate = true;
  wood.add(moss);

  const leafMap = leafTexture();
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: leafMap, vertexColors: true, side: THREE.DoubleSide, roughness: .88, metalness: 0 });
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMaterial, leaves.length);
  const dummy = new THREE.Object3D();
  leaves.forEach((leaf, index) => {
    dummy.position.copy(leaf.position); dummy.quaternion.copy(leaf.quaternion); dummy.scale.copy(leaf.scale); dummy.updateMatrix();
    leafMesh.setMatrixAt(index, dummy.matrix); leafMesh.setColorAt(index, leaf.color);
  });
  leafMesh.instanceMatrix.needsUpdate = true; if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  canopy.add(leafMesh);

  return { treeRig, canopy };
}

/* ————————————————————— scene assembly ————————————————————— */

export function createGodswood(options: Options): Godswood | null {
  const { canvas, root, quality, reducedMotion, getProgress } = options;
  const mobile = quality === 'mobile';

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !mobile, powerPreference: 'low-power' });
  } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.25));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  // Mist: objects dissolve into the page's own paper colour with distance.
  scene.fog = new THREE.Fog(0xe7e0d1, mobile ? 21 : 25, mobile ? 46 : 58);
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 110);
  // Phone: pull the camera in and tighten the FOV — the stage is narrow and
  // portrait, so the old far/wide framing made the tree read tiny.
  camera.position.set(0, 4.9, mobile ? 19 : 22.5);

  const hemi = new THREE.HemisphereLight(0xc9d2c1, 0x252d27, 1.3); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd8c0, 3.1); sun.position.set(-5, 10, 7); scene.add(sun);
  const fill = new THREE.DirectionalLight(0x8da9a2, 1.2); fill.position.set(6, 5, -5); scene.add(fill);
  const redRim = new THREE.DirectionalLight(0x9d3143, 1.35); redRim.position.set(4, 8, -7); scene.add(redRim);
  const heartGlow = new THREE.PointLight(0xa42b3b, mobile ? 2.2 : 3.8, 16, 2); heartGlow.position.set(-1.5, 6.5, -2.2); scene.add(heartGlow);

  // Ground: damp soil disc, contact shadow, dark pool.
  const soilMaps = soilTexture();
  const soilMaterial = new THREE.MeshStandardMaterial({ map: soilMaps.color, bumpMap: soilMaps.bump, bumpScale: .085, roughness: 1, color: 0xffffff });
  const ground = new THREE.Mesh(soilGeometry(), soilMaterial);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.17; scene.add(ground);

  const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 256;
  const shadowCtx = shadowCanvas.getContext('2d')!;
  const shadowGradient = shadowCtx.createRadialGradient(128, 128, 8, 128, 128, 126);
  shadowGradient.addColorStop(0, 'rgba(37,31,20,.26)'); shadowGradient.addColorStop(.48, 'rgba(37,31,20,.12)'); shadowGradient.addColorStop(1, 'rgba(37,31,20,0)');
  shadowCtx.fillStyle = shadowGradient; shadowCtx.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(4.8, 48), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -.09; scene.add(shadow);

  const poolMap = poolTexture();
  const pool = new THREE.Mesh(new THREE.CircleGeometry(POOL.radius, 48), new THREE.MeshBasicMaterial({ map: poolMap, transparent: true, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(POOL.x, -.148, POOL.z); scene.add(pool);

  // The tree.
  const leafGeo = leafGeometry();
  const { treeRig, canopy } = makeTree(leafGeo, mobile);
  scene.add(treeRig);
  const litter = makeLeafLitter(scene, leafGeo, mobile);
  const fallingLeaves = makeFallingLeaves(scene, leafGeo, mobile);

  // Golden dust motes drifting through the grove.
  const dustCount = mobile ? 90 : 180;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - .5) * 26;
    dustPositions[i * 3 + 1] = (Math.random() - .5) * 9;
    dustPositions[i * 3 + 2] = (Math.random() - .5) * 8;
  }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xe5c982, size: .05, transparent: true, opacity: .4, sizeAttenuation: true }));
  scene.add(dust);

  /* ————— state + loop ————— */
  let active = false;
  let motionEnabled = !reducedMotion;
  let raf = 0;
  let lastFrame = 0;
  let smoothedOrbit = 0;
  let windSmooth = 0;
  let spinOffset = 0;
  const pointer = new THREE.Vector2();
  const pointerTarget = new THREE.Vector2();

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.fov = mobile ? 44 : 42;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !motionEnabled) return;
    const rect = root.getBoundingClientRect();
    pointerTarget.set(
      THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width - .5) * 2, -1, 1),
      THREE.MathUtils.clamp(((event.clientY - rect.top) / rect.height - .5) * 2, -1, 1),
    );
  };
  const onPointerLeave = () => pointerTarget.set(0, 0);
  root.addEventListener('pointermove', onPointerMove, { passive: true });
  root.addEventListener('pointerleave', onPointerLeave, { passive: true });

  const renderFrame = (dt: number, time: number) => {
    const wind = getWind();
    // Ease toward the wind so phase changes feel like weather, not switches.
    windSmooth += (wind.strength - windSmooth) * (1 - Math.exp(-dt * 2.6));
    spinOffset *= Math.exp(-dt * 1.7);
    const gustJerk = Math.max(0, windSmooth - .65) / .35; // 0..1, only in a gust

    if (motionEnabled) {
      pointer.lerp(pointerTarget, 1 - Math.exp(-8 * dt));
      const elapsed = time * .001;
      const targetOrbit = getProgress() * Math.PI * 2;
      smoothedOrbit = THREE.MathUtils.damp(smoothedOrbit, targetOrbit, mobile ? 9 : 7, dt);
      // Whole-tree motion: scroll orbit + slow auto drift + pointer + wind lean.
      treeRig.rotation.y = smoothedOrbit + elapsed * .025 + pointer.x * .42
        + wind.dir * windSmooth * .05 + spinOffset;
      // Branch shake: a steady lean with the air, plus a high-frequency rattle
      // that only switches on inside a real gust.
      treeRig.rotation.z = Math.sin(elapsed * .38) * .006 + pointer.x * .012
        + wind.dir * windSmooth * .03
        + Math.sin(elapsed * 15 + Math.sin(elapsed * 7.3) * 2) * .015 * gustJerk;
      treeRig.rotation.x = Math.sin(elapsed * .52 + 1.4) * .004 * windSmooth;
      // Canopy: constant micro-flutter that swells with the wind (leaves move
      // even when the trunk is calm).
      canopy.rotation.x = Math.sin(elapsed * .72) * .018 + pointer.y * .008 + Math.sin(elapsed * 3.1) * .012 * windSmooth;
      canopy.rotation.z = Math.sin(elapsed * .54 + .8) * .014 + pointer.x * .01
        + wind.dir * Math.sin(elapsed * 2.3) * .016 * windSmooth;
      heartGlow.intensity = (mobile ? 2.2 : 3.8) + Math.sin(elapsed * 1.1) * .18 + windSmooth * .5;
      dust.position.x = wind.dir * windSmooth * .6 + Math.sin(elapsed * .12) * .3;
      dust.position.y = Math.sin(elapsed * .09) * .15;
      fallingLeaves.update(dt, elapsed, wind, true);
    }
    treeRig.updateMatrixWorld(true);
    const desiredX = motionEnabled ? pointer.x * (mobile ? .28 : .7) : 0;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredX, motionEnabled ? 5.5 : 8, dt);
    const desiredY = motionEnabled ? 5.05 - pointer.y * .32 : 5.1;
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredY, 5.5, dt);
    camera.lookAt((mobile ? 0 : .45) + pointer.x * .24, 4.45 + pointer.y * .12, 0);
    renderer.render(scene, camera);
  };

  const tick = (time: number) => {
    raf = 0;
    if (!active || !motionEnabled) return;
    if (time - lastFrame < 15.5) { raf = requestAnimationFrame(tick); return; } // cap ~60fps
    const dt = lastFrame ? Math.min((time - lastFrame) / 1000, .05) : 1 / 60;
    lastFrame = time;
    renderFrame(dt, time);
    raf = requestAnimationFrame(tick);
  };
  const syncLoop = () => {
    if (active && motionEnabled && !raf) { lastFrame = 0; raf = requestAnimationFrame(tick); }
    else if ((!active || !motionEnabled) && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  const renderStatic = () => { lastFrame = 0; renderFrame(1 / 60, performance.now()); };

  renderStatic(); // first paint (also the permanent frame under reduced motion)

  return {
    setActive(value) { active = value; syncLoop(); },
    setRotationEnabled(value) {
      motionEnabled = value;
      syncLoop();
      if (!motionEnabled) renderStatic();
    },
    addSpin(delta) { spinOffset += delta; },
    snapshot() {
      try {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        // Render one frame at 2× for a crisp share image — drawing buffer
        // only (updateStyle stays false), then restore the live ratio.
        const ratio = renderer.getPixelRatio();
        renderer.setPixelRatio(2);
        renderer.setSize(rect.width, rect.height, false);
        renderStatic();
        // Project the tree's bounding box and crop to it (+8% padding),
        // aspect-fitted in pixel space — the tree fills the selfie the same
        // way on every device and orientation.
        const bufferWidth = canvas.width;
        const bufferHeight = canvas.height;
        const corners: Array<[number, number, number]> = [
          [-6.6, -.3, -5.4], [6.6, -.3, -5.4], [-6.6, -.3, 5.4], [6.6, -.3, 5.4],
          [-6.6, 9.8, -5.4], [6.6, 9.8, -5.4], [-6.6, 9.8, 5.4], [6.6, 9.8, 5.4],
        ];
        let minX = 1; let maxX = 0; let minY = 1; let maxY = 0;
        const point = new THREE.Vector3();
        for (const [x, y, z] of corners) {
          point.set(x, y, z).project(camera);
          const fx = point.x * .5 + .5;
          const fy = 1 - (point.y * .5 + .5);
          if (fx < minX) minX = fx;
          if (fx > maxX) maxX = fx;
          if (fy < minY) minY = fy;
          if (fy > maxY) maxY = fy;
        }
        let cropWidth = (maxX - minX) * 1.16;
        let cropHeight = (maxY - minY) * 1.16;
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        const targetAspect = 16 / 10;
        if (cropWidth * bufferWidth / (cropHeight * bufferHeight) > targetAspect) {
          cropHeight = cropWidth * bufferWidth / (targetAspect * bufferHeight);
        } else {
          cropWidth = cropHeight * bufferHeight * targetAspect / bufferWidth;
        }
        if (cropWidth > 1 || cropHeight > 1) {
          const scale = Math.max(cropWidth, cropHeight);
          cropWidth /= scale;
          cropHeight /= scale;
        }
        const cropX = Math.min(Math.max(centerX - cropWidth / 2, 0), 1 - cropWidth);
        const cropY = Math.min(Math.max(centerY - cropHeight / 2, 0), 1 - cropHeight);
        const url = canvas.toDataURL('image/png');
        renderer.setPixelRatio(ratio);
        renderer.setSize(rect.width, rect.height, false);
        if (![cropX, cropY, cropWidth, cropHeight].every(Number.isFinite)) {
          return { url, crop: { x: 0, y: 0, w: 1, h: 1 } };
        }
        return { url, crop: { x: cropX, y: cropY, w: cropWidth, h: cropHeight } };
      } catch { return null; }
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf); raf = 0;
      resizeObserver.disconnect();
      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('pointerleave', onPointerLeave);
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => {
            if ('map' in material && material.map) material.map.dispose();
            if ('bumpMap' in material && material.bumpMap) material.bumpMap.dispose();
            if ('roughnessMap' in material && material.roughnessMap) material.roughnessMap.dispose();
            material.dispose();
          });
        }
      });
      litter.dispose();
      fallingLeaves.dispose();
      leafGeo.dispose();
      renderer.dispose();
    },
  };
}
