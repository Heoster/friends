import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Link } from 'react-router-dom';
import type { Friend } from '../types';
import { playSfx } from '../lib/sfx';


type Props = { friends: Friend[]; quality: 'full' | 'mobile' };
type LeafInstance = { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3; color: THREE.Color };

const PALETTE = [0x812333, 0x9f2838, 0xb93542, 0xd34a4d, 0xe05c5b];

function barkTexture(lowQuality = false) {
  const canvas = document.createElement('canvas'); canvas.width = lowQuality ? 256 : 512; canvas.height = lowQuality ? 512 : 1024;
  const ctx = canvas.getContext('2d')!; const width = canvas.width; const height = canvas.height;
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, '#73776d'); gradient.addColorStop(.2, '#d5d4c5'); gradient.addColorStop(.46, '#f4efdf'); gradient.addColorStop(.72, '#c4c8b9'); gradient.addColorStop(1, '#6d736a');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  let seed = 61973;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < (lowQuality ? 210 : 430); i++) {
    const x = random() * width; const w = (lowQuality ? .35 : .4) + random() * (lowQuality ? 3 : 5); const alpha = .05 + random() * .27;
    ctx.strokeStyle = random() > .47 ? `rgba(34,35,30,${alpha})` : `rgba(248,239,212,${alpha * .65})`;
    ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (random() - .5) * width * .06, height * .23, x + (random() - .5) * width * .04, height * .62, x + (random() - .5) * width * .08, height); ctx.stroke();
  }
  for (let i = 0; i < (lowQuality ? 14 : 28); i++) {
    const x = random() * width; const y = random() * height; const h = height * (.025 + random() * .16);
    ctx.strokeStyle = `rgba(20,14,10,${.1 + random() * .18})`; ctx.lineWidth = 1 + random() * (lowQuality ? 2 : 3);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (random() - .5) * 10, y + h); ctx.stroke();
  }
  // Fine natural pitting breaks the smoothness between long bark ridges.
  for (let i = 0; i < (lowQuality ? 420 : 1500); i++) {
    const x = random() * width; const y = random() * height; const radius = .35 + random() * (lowQuality ? 1.1 : 1.8);
    ctx.fillStyle = random() > .52 ? `rgba(44,35,31,${.035 + random() * .1})` : `rgba(255,249,231,${.04 + random() * .12})`;
    ctx.beginPath(); ctx.ellipse(x, y, radius * 1.6, radius, random() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  // Subtle elongated bark knots and old limb scars break up the repeated grain.
  for (let i = 0; i < (lowQuality ? 8 : 14); i++) {
    const x = width * (.055 + random() * .89); const y = height * (.045 + random() * .91); const rx = width * (.01 + random() * .02); const ry = height * (.014 + random() * .025);
    ctx.save(); ctx.translate(x, y); ctx.rotate((random() - .5) * .16);
    for (let ring = 0; ring < 3; ring++) {
      ctx.beginPath(); ctx.ellipse(0, 0, rx * (1 + ring * .52), ry * (1 + ring * .28), 0, 0, Math.PI * 2);
      ctx.strokeStyle = ring === 0 ? 'rgba(25,16,11,.38)' : 'rgba(215,184,133,.12)'; ctx.lineWidth = ring === 0 ? 2 : 1; ctx.stroke();
    }
    ctx.restore();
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
  // Fine fissures and raised cambium ridges create actual relief under grazing light.
  for (let i = 0; i < (lowQuality ? 90 : 240); i++) {
    const x = random() * width; const y = random() * height; const length = 15 + random() * (lowQuality ? 90 : 180);
    bumpCtx.strokeStyle = random() > .5 ? 'rgba(20,20,20,.34)' : 'rgba(250,250,250,.2)';
    bumpCtx.lineWidth = .5 + random() * 1.8; bumpCtx.beginPath(); bumpCtx.moveTo(x, y);
    bumpCtx.lineTo(x + (random() - .5) * 8, Math.min(height, y + length)); bumpCtx.stroke();
  }
  for (let i = 0; i < (lowQuality ? 120 : 420); i++) {
    const x = random() * width; const y = random() * height; const radius = .45 + random() * 2.2;
    bumpCtx.fillStyle = random() > .5 ? `rgba(18,18,18,${.08 + random() * .2})` : `rgba(250,250,250,${.06 + random() * .16})`;
    bumpCtx.beginPath(); bumpCtx.ellipse(x, y, radius * 1.35, radius, random() * Math.PI, 0, Math.PI * 2); bumpCtx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas); const bump = new THREE.CanvasTexture(bumpCanvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(2, 1);
  bump.colorSpace = THREE.NoColorSpace; bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(2, 1);
  return { color: texture, bump };
}

function soilTexture() {
  const size = 512;
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const base = ctx.createRadialGradient(size * .46, size * .42, 12, size * .5, size * .5, size * .72);
  base.addColorStop(0, '#574b35'); base.addColorStop(.62, '#493d2d'); base.addColorStop(1, '#352e24');
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  const bumpCanvas = document.createElement('canvas'); bumpCanvas.width = bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d')!; bumpCtx.fillStyle = '#808080'; bumpCtx.fillRect(0, 0, size, size);
  let seed = 29617;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 4200; i++) {
    const x = random() * size; const y = random() * size; const radius = .45 + random() * 2.7; const alpha = .035 + random() * .14;
    const dark = random() > .48;
    ctx.fillStyle = dark ? `rgba(22,18,13,${alpha})` : `rgba(218,190,137,${alpha})`;
    ctx.beginPath(); ctx.ellipse(x, y, radius * (1.2 + random()), radius, random() * Math.PI, 0, Math.PI * 2); ctx.fill();
    bumpCtx.fillStyle = dark ? `rgba(25,25,25,${.1 + random() * .2})` : `rgba(244,244,244,${.08 + random() * .18})`;
    bumpCtx.beginPath(); bumpCtx.ellipse(x, y, radius * 1.4, radius, 0, 0, Math.PI * 2); bumpCtx.fill();
  }
  // A few soft pebble shapes and fine root-hair strokes keep the soil patch from reading as a flat disk.
  for (let i = 0; i < 70; i++) {
    const x = random() * size; const y = random() * size; const rx = 2 + random() * 5; const ry = 1 + random() * 2.5;
    ctx.fillStyle = `rgba(${random() > .5 ? '30,25,19' : '198,175,132'},${.08 + random() * .12})`;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, random() * Math.PI, 0, Math.PI * 2); ctx.fill();
    bumpCtx.fillStyle = random() > .5 ? 'rgba(20,20,20,.18)' : 'rgba(250,250,250,.16)';
    bumpCtx.beginPath(); bumpCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); bumpCtx.fill();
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

function leafGeometry() {
  // Five-lobed, gently cupped red heart-tree leaves.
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

function makeLeafLitter(scene: THREE.Scene, geometry: THREE.BufferGeometry, lowQuality: boolean) {
  const count = lowQuality ? 48 : 110;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D(); let seed = 17531;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2; const radius = .75 + Math.sqrt(random()) * 3.3; const size = .055 + random() * .11;
    dummy.position.set(Math.cos(angle) * radius, -.135 + random() * .012, Math.sin(angle) * radius);
    dummy.rotation.set(-Math.PI / 2 + (random() - .5) * .16, random() * Math.PI * 2, (random() - .5) * .15);
    dummy.scale.set(size * 1.2, size, .025); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, new THREE.Color(PALETTE[Math.floor(random() * PALETTE.length)]).multiplyScalar(.46 + random() * .42));
  }
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  return { dispose() { mesh.removeFromParent(); material.dispose(); } };
}

function makeDriftingLeaves(scene: THREE.Scene, geometry: THREE.BufferGeometry, lowQuality: boolean) {
  const count = lowQuality ? 28 : 52;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .82 });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false; mesh.castShadow = false;
  let seed = 71291;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const seeds = Array.from({ length: count }, () => ({
    x: (random() - .5) * 6.6, z: -1.8 + random() * 4.8,
    phase: random(), speed: .42 + random() * .55, size: .16 + random() * .14,
    sway: .7 + random() * .8, spin: .7 + random() * 1.1,
    tint: new THREE.Color(PALETTE[Math.floor(random() * PALETTE.length)]),
  }));
  const dummy = new THREE.Object3D();
  seeds.forEach((leaf, index) => { mesh.setColorAt(index, leaf.tint); });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  const update = (time: number) => {
    seeds.forEach((leaf, index) => {
      const cycle = (leaf.phase + time * .0001 * leaf.speed) % 1;
      const gust = Math.sin(time * .00032 + leaf.phase * 8) * .32;
      dummy.position.set(
        leaf.x + Math.sin(time * .00052 + index * 1.7) * leaf.sway + gust * cycle,
        8.45 - cycle * 9.15,
        leaf.z + Math.cos(time * .00036 + index * 1.3) * .48,
      );
      dummy.rotation.set(.25 + Math.sin(time * .0007 + index) * .8, time * .00042 * leaf.spin + index, Math.sin(time * .0006 + index * 1.7) * 1.05);
      dummy.scale.set(leaf.size * .72, leaf.size, .035); dummy.updateMatrix(); mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { update, dispose() { mesh.removeFromParent(); material.dispose(); } };
}

function makeTree(scene: THREE.Scene, leafGeometryData: THREE.BufferGeometry, quality: Props['quality']) {
  const mobile = quality === 'mobile';
  const barkMaps = barkTexture(mobile);
  const bark = barkMaps.color; const barkBump = barkMaps.bump;
  const barkMaterial = new THREE.MeshStandardMaterial({ map: bark, bumpMap: barkBump, roughnessMap: barkBump, bumpScale: mobile ? .22 : .34, color: 0xffffff, roughness: .96 });
  const treeRig = new THREE.Group(); scene.add(treeRig);
  const wood = new THREE.Group(); treeRig.add(wood);
  const timberParts: THREE.BufferGeometry[] = [];
  const leaves: LeafInstance[] = []; let seed = 334459;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  const trunkPoints = [new THREE.Vector3(0, .12, 0), new THREE.Vector3(-.2, 1.8, .08), new THREE.Vector3(.2, 3.8, -.1), new THREE.Vector3(-.16, 5.7, .14), new THREE.Vector3(.18, 7.45, -.03), new THREE.Vector3(0, 8.5, -.08)];
  timberParts.push(taperedBranch(trunkPoints, .88, .075));

  // Broad, crooked buttress roots reach through the leaf litter like old knuckles.
  for (let i = 0; i < 10; i++) {
    const angle = i / 10 * Math.PI * 2 + (random() - .5) * .3; const dir = new THREE.Vector3(Math.cos(angle), -.12 - random() * .1, Math.sin(angle)).normalize();
    const reach = 1.45 + random() * 1.25;
    const points = [new THREE.Vector3(0, .34, 0), new THREE.Vector3(dir.x * .62, .18, dir.z * .62), new THREE.Vector3(dir.x * reach * .72, -.02, dir.z * reach * .72), new THREE.Vector3(dir.x * reach, -.13, dir.z * reach)];
    timberParts.push(taperedBranch(points, .36, .028));
  }

  type CrownNode = { position: THREE.Vector3; direction: THREE.Vector3; parent: number; children: number[]; depth: number };
  const nodes: CrownNode[] = [];
  // Uneven scaffold boughs create a few strong limbs; smaller branches compete for open crown space.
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
  // A restrained central leader lets the crown rise organically rather than form a flat umbrella.
  const leaderStart = new THREE.Vector3(-.08, 5.7, .1);
  const leaderDirection = new THREE.Vector3(.04, 1, .02).normalize();
  const leaderEnd = leaderStart.clone().addScaledVector(leaderDirection, 1.75);
  timberParts.push(taperedBranch([leaderStart, leaderStart.clone().lerp(leaderEnd, .5), leaderEnd], .19, .105));
  nodes.push({ position: leaderEnd, direction: leaderDirection, parent: -1, children: [], depth: 0 });

  // Space-colonization growth. A crown envelope is seeded with overdispersed attraction
  // points; later surface points add the fine outer twigs described in the reference paper.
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
  const attractionPoints = makeAttractionPoints(mobile ? 190 : 360, .62, mobile ? .29 : .25);
  const fineAttractionPoints = makeAttractionPoints(mobile ? 145 : 280, 1, mobile ? .18 : .16);
  const coarseIterations = 16;
  const totalIterations = 34;
  const nodeLimit = mobile ? 760 : 1360;
  let remaining = attractionPoints;
  for (let iteration = 0; iteration < totalIterations && nodes.length < nodeLimit; iteration++) {
    const finePhase = iteration >= coarseIterations;
    if (iteration === coarseIterations) remaining.push(...fineAttractionPoints);
    if (!remaining.length) { if (finePhase) break; else continue; }
    const influenceRadius = finePhase ? (mobile ? 1.35 : 1.55) : (mobile ? 2.35 : 2.65);
    const killDistance = finePhase ? (mobile ? .2 : .22) : (mobile ? .36 : .4);
    const killDistanceSq = killDistance * killDistance;
    const segmentLength = finePhase ? (mobile ? .17 : .19) : (mobile ? .31 : .34);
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
      // Keep nearby limbs from crossing while allowing joins at a parent fork.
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

  // Pipe-model inspired taper: thick limbs carry more terminal shoots; twigs stay slender.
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
    if (!node.children.length) addLeafCluster(node.position, node.direction, mobile ? 18 : 30, leaves, random);
    else if (node.depth > 2 && node.depth % 3 === 0) addLeafCluster(node.position, node.direction, mobile ? 1 : 2, leaves, random);
  });
  const mergedTimber = mergeGeometries(timberParts, false);
  if (mergedTimber) {
    timberParts.forEach(geometry => geometry.dispose());
    const timber = new THREE.Mesh(mergedTimber, barkMaterial); timber.castShadow = true; wood.add(timber);
  } else {
    timberParts.forEach(geometry => { const part = new THREE.Mesh(geometry, barkMaterial); part.castShadow = true; wood.add(part); });
  }
  // An original, deeply carved old-tree visage rooted into the pale trunk.
  const carvedFace = new THREE.Group();
  const hollowMaterial = new THREE.MeshStandardMaterial({ color: 0x352628, roughness: 1 });
  const innerRidgeMaterial = new THREE.MeshStandardMaterial({ color: 0x777064, roughness: .96 });
  const sapMaterial = new THREE.MeshStandardMaterial({ color: 0x9f172b, roughness: .34, metalness: .01 });
  const eyeShape = new THREE.SphereGeometry(1, 20, 12);
  const faceTube = (points: THREE.Vector3[], radius: number, material: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8, false), material);
    mesh.castShadow = true; mesh.receiveShadow = true; carvedFace.add(mesh); return mesh;
  };
  for (const side of [-1, 1]) {
    const hollow = new THREE.Mesh(eyeShape, hollowMaterial);
    hollow.position.set(side * .145, 6.61 + (side > 0 ? .018 : -.012), .205); hollow.rotation.z = side * .045; hollow.scale.set(side > 0 ? .106 : .112, .078, .038); carvedFace.add(hollow);
    // Knotted raised brows and a shallow outer socket rim make the expression read at phone scale.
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
  }
  // Weathered bark folds run into the carved hollows so the face appears grown from the trunk.
  for (const side of [-1, 1]) {
    faceTube([
      new THREE.Vector3(side * .29, 6.97, .14), new THREE.Vector3(side * .31, 6.77, .19),
      new THREE.Vector3(side * .30, 6.52, .21), new THREE.Vector3(side * .33, 6.27, .17),
      new THREE.Vector3(side * .30, 6.06, .15),
    ], .014, barkMaterial);
  }
  // A knotted bridge, broad nose, and nostril hollows carve the centre of the trunk.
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
  carvedFace.traverse(object => { if (object instanceof THREE.Mesh) { object.castShadow = true; object.receiveShadow = true; } });
  // Seat the face on the broad lower bole, not among the crown branches.
  carvedFace.position.set(.09, -3.25, .31);
  wood.add(carvedFace);
  const mossGeometry = new THREE.SphereGeometry(1, 10, 7);
  const mossMaterial = new THREE.MeshStandardMaterial({ color: 0x3d4d36, roughness: 1 });
  const moss = new THREE.InstancedMesh(mossGeometry, mossMaterial, quality === 'mobile' ? 22 : 48);
  const mossDummy = new THREE.Object3D(); let mossSeed = 8127;
  const mossRandom = () => { mossSeed = (mossSeed * 16807) % 2147483647; return (mossSeed - 1) / 2147483646; };
  for (let i = 0; i < moss.count; i++) {
    const angle = mossRandom() * Math.PI * 2; const radius = .62 + mossRandom() * 1.48; const size = .065 + mossRandom() * .1;
    mossDummy.position.set(Math.cos(angle) * radius, -.025 + mossRandom() * .06, Math.sin(angle) * radius);
    mossDummy.scale.set(size * 2, size * .38, size * 1.35); mossDummy.rotation.y = angle; mossDummy.updateMatrix(); moss.setMatrixAt(i, mossDummy.matrix);
    moss.setColorAt(i, new THREE.Color().setHSL(.23 + mossRandom() * .1, .18 + mossRandom() * .19, .13 + mossRandom() * .1));
  }
  moss.instanceMatrix.needsUpdate = true; if (moss.instanceColor) moss.instanceColor.needsUpdate = true;
  moss.castShadow = true; wood.add(moss);
  eyeShape.dispose();

  const groundShadowCanvas = document.createElement('canvas'); groundShadowCanvas.width = groundShadowCanvas.height = 256;
  const shadowCtx = groundShadowCanvas.getContext('2d')!; const shadowGradient = shadowCtx.createRadialGradient(128, 128, 8, 128, 128, 126);
  shadowGradient.addColorStop(0, 'rgba(37,31,20,.24)'); shadowGradient.addColorStop(.48, 'rgba(37,31,20,.11)'); shadowGradient.addColorStop(1, 'rgba(37,31,20,0)');
  shadowCtx.fillStyle = shadowGradient; shadowCtx.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(4.8, 48), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(groundShadowCanvas), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -.09; scene.add(shadow);

  const leafMap = leafTexture();
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: leafMap, vertexColors: true, side: THREE.DoubleSide, roughness: .88, metalness: 0 });
  const canopy = new THREE.Group(); treeRig.add(canopy);
  const leafMesh = new THREE.InstancedMesh(leafGeometryData, leafMaterial, leaves.length);
  const dummy = new THREE.Object3D();
  leaves.forEach((leaf, index) => {
    dummy.position.copy(leaf.position); dummy.quaternion.copy(leaf.quaternion); dummy.scale.copy(leaf.scale); dummy.updateMatrix();
    leafMesh.setMatrixAt(index, dummy.matrix); leafMesh.setColorAt(index, leaf.color);
  });
  leafMesh.instanceMatrix.needsUpdate = true; if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  leafMesh.castShadow = false; leafMesh.receiveShadow = false; canopy.add(leafMesh);
  return { treeRig, canopy, shadow, dispose() { bark.dispose(); barkBump.dispose(); barkMaterial.dispose(); leafMap.dispose(); leafMaterial.dispose(); hollowMaterial.dispose(); innerRidgeMaterial.dispose(); sapMaterial.dispose(); mossMaterial.dispose(); treeRig.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); }); leafGeometryData.dispose(); } };
}

export default function FriendTree({ friends, quality }: Props) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef(0);
  const friendIndexRef = useRef(0);
  const resumeTickerRef = useRef<() => void>(() => {});
  const [rotationEnabled, setRotationEnabled] = useState(() => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const rotationEnabledRef = useRef(rotationEnabled);
  rotationEnabledRef.current = rotationEnabled;
  const [activeFriendIndex, setActiveFriendIndex] = useState(0);
  friendIndexRef.current = activeFriendIndex;
  const activeFriend = friends[activeFriendIndex] || friends[0];

  useEffect(() => {
    const root = section.current; const canvasNode = canvas.current;
    if (!root || !canvasNode) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) { setActiveFriendIndex(0); root.classList.add('tree-motion-reduced'); }
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: canvasNode, alpha: true, antialias: true, powerPreference: 'low-power' }); }
    catch { root.classList.add('tree-webgl-failed'); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'mobile' ? 1 : 1.25));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = false; // The contact-shadow card and directional shading keep mobile/software GPUs responsive.
    renderer.setClearColor(0x111a14, 0);
    const scene = new THREE.Scene(); scene.background = null; scene.fog = null;
    const camera = new THREE.PerspectiveCamera(42, 1, .1, 80); camera.position.set(0, 4.9, quality === 'mobile' ? 24.5 : 22.5);
    const hemi = new THREE.HemisphereLight(0xc9d2c1, 0x252d27, 1.25); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffd8c0, 3.25); sun.position.set(-5, 10, 7); sun.castShadow = false;
    sun.shadow.mapSize.set(quality === 'mobile' ? 256 : 1024, quality === 'mobile' ? 256 : 1024);
    sun.shadow.camera.left = -12; sun.shadow.camera.right = 12; sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -4;
    sun.shadow.camera.near = .1; sun.shadow.camera.far = 36; sun.shadow.bias = -.00025; sun.shadow.normalBias = .035;
    sun.shadow.camera.updateProjectionMatrix(); scene.add(sun);
    const fill = new THREE.DirectionalLight(0x8da9a2, 1.25); fill.position.set(6, 5, -5); scene.add(fill);
    const redRim = new THREE.DirectionalLight(0x9d3143, 1.2); redRim.position.set(4, 8, -7); scene.add(redRim);
    const heartGlow = new THREE.PointLight(0xa42b3b, quality === 'mobile' ? 2.2 : 3.8, 16, 2); heartGlow.position.set(-1.5, 6.5, -2.2); scene.add(heartGlow);
  const soilMaps = soilTexture();
  const soilMaterial = new THREE.MeshStandardMaterial({ map: soilMaps.color, bumpMap: soilMaps.bump, bumpScale: .085, roughness: 1, color: 0xffffff });
  const ground = new THREE.Mesh(soilGeometry(), soilMaterial);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.17; ground.receiveShadow = true; scene.add(ground);
  const leafGeo = leafGeometry();
  const leafLitter = makeLeafLitter(scene, leafGeo, quality === 'mobile');
  const tree = makeTree(scene, leafGeo, quality);
  const driftingLeaves = makeDriftingLeaves(scene, leafGeo, quality === 'mobile');
    let active = false; let width = 1; let height = 1; let raf = 0; let previousFrameTime = 0; let smoothedOrbit = 0;
    const pointerTarget = new THREE.Vector2(); const pointer = new THREE.Vector2();
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !rotationEnabledRef.current) return;
      const rect = canvasNode.parentElement?.getBoundingClientRect() || canvasNode.getBoundingClientRect();
      pointerTarget.set(
        THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width - .5) * 2, -1, 1),
        THREE.MathUtils.clamp(((event.clientY - rect.top) / rect.height - .5) * 2, -1, 1),
      );
    };
    const onPointerLeave = () => pointerTarget.set(0, 0);
    const updateScrollProgress = () => {
      const rect = root.getBoundingClientRect();
      const travel = Math.max(1, root.offsetHeight - window.innerHeight);
      const progress = THREE.MathUtils.clamp(-rect.top / travel, 0, 1);
      progressRef.current = progress;
      const next = Math.min(friends.length - 1, Math.floor(progress * friends.length));
      if (next !== friendIndexRef.current) { friendIndexRef.current = next; setActiveFriendIndex(next); }
    };
    root.addEventListener('pointermove', onPointerMove, { passive: true });
    root.addEventListener('pointerleave', onPointerLeave, { passive: true });
    const resize = () => {
      const rect = canvasNode.getBoundingClientRect(); if (!rect.width || !rect.height) return;
      width = rect.width; height = rect.height;
      const compact = quality === 'mobile';
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1 : 1.25));
      renderer.setSize(width, height, false);
      tree.treeRig.scale.setScalar(compact ? .9 : 1);
      camera.position.z = compact ? 24.5 : 22.5;
      camera.aspect = width / height; camera.fov = compact ? 48 : 42; camera.updateProjectionMatrix();
    };
    resize(); updateScrollProgress();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('resize', updateScrollProgress, { passive: true });
    window.addEventListener('scroll', updateScrollProgress, { passive: true });
    const canvasResizeObserver = new ResizeObserver(resize); canvasResizeObserver.observe(canvasNode);
    const ticker = (time: number) => {
      if (!active) { raf = 0; previousFrameTime = 0; return; }
      const frameInterval = 1000 / 60;
      if (previousFrameTime && time - previousFrameTime < frameInterval) { raf = requestAnimationFrame(ticker); return; }
      const delta = previousFrameTime ? Math.min((time - previousFrameTime) / 1000, .05) : 1 / 30;
      previousFrameTime = time;
      const motionEnabled = rotationEnabledRef.current;
      const p = motionEnabled ? progressRef.current : 0;
      const pointerEase = 1 - Math.exp(-8 * delta);
      pointer.lerp(pointerTarget, pointerEase);
      if (motionEnabled) {
        const elapsed = time * .001;
        const targetOrbit = p * Math.PI * 2;
        smoothedOrbit = THREE.MathUtils.damp(smoothedOrbit, targetOrbit, quality === 'mobile' ? 9 : 7, delta);
        tree.treeRig.rotation.y = smoothedOrbit + elapsed * .025 + pointer.x * .42;
        tree.treeRig.rotation.x = pointer.y * .045;
        tree.treeRig.rotation.z = Math.sin(elapsed * .38) * .006 + pointer.x * .012;
        tree.canopy.rotation.x = Math.sin(elapsed * .72) * .018 + pointer.y * .008;
        tree.canopy.rotation.z = Math.sin(elapsed * .54 + .8) * .014 + pointer.x * .01;
        driftingLeaves.update(time);
        heartGlow.intensity = (quality === 'mobile' ? 2.2 : 3.8) + Math.sin(elapsed * 1.1) * .18;
      }
      tree.treeRig.updateMatrixWorld(true);
      const desiredX = motionEnabled ? pointer.x * (quality === 'mobile' ? .28 : .7) : 0;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredX, motionEnabled ? 5.5 : 8, delta);
      const desiredY = motionEnabled ? 5.05 - pointer.y * .32 : 5.1;
      camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredY, 5.5, delta);
      camera.lookAt((quality === 'mobile' ? 0 : .45) + pointer.x * .24, 4.45 + pointer.y * .12, 0);
      renderer.render(scene, camera);
      if (rotationEnabledRef.current) raf = requestAnimationFrame(ticker);
      else raf = 0;
    };
    resumeTickerRef.current = () => {
      if (active && rotationEnabledRef.current && !raf) raf = requestAnimationFrame(ticker);
    };
    const observer = new IntersectionObserver(entries => {
      active = entries.some(entry => entry.isIntersecting);
      if (active && !raf) raf = requestAnimationFrame(ticker);
      else if (!active && raf) { cancelAnimationFrame(raf); raf = 0; }
    });
    observer.observe(root);
    return () => {
      cancelAnimationFrame(raf); observer.disconnect(); canvasResizeObserver.disconnect(); window.removeEventListener('resize', resize); window.removeEventListener('resize', updateScrollProgress); window.removeEventListener('scroll', updateScrollProgress); root.removeEventListener('pointermove', onPointerMove); root.removeEventListener('pointerleave', onPointerLeave);
      resumeTickerRef.current = () => {};
      leafLitter.dispose(); driftingLeaves.dispose();
      tree.dispose(); tree.shadow.geometry.dispose(); ground.geometry.dispose(); soilMaterial.dispose(); soilMaps.color.dispose(); soilMaps.bump.dispose();
      (ground.material as THREE.Material).dispose(); (tree.shadow.material as THREE.MeshBasicMaterial).map?.dispose(); tree.shadow.material.dispose(); renderer.dispose();
      root.classList.remove('tree-webgl-failed', 'tree-motion-reduced');
    };
  }, [friends.length, quality]);
  useEffect(() => { resumeTickerRef.current(); }, [rotationEnabled]);

  const safeProfileNote = activeFriend && ['public-bio', 'public-limited'].includes(activeFriend.profileStatus) && activeFriend.profileSummary
    ? activeFriend.profileSummary
    : 'Public bio confirm nahi hui—face se pehchaan ya details guess nahi ki.';
  return <>
    <div className="friend-tree-intro">
      <div><p>ONE ROOT · {friends.length} DOST · ONE FULL ORBIT</p><h3 id="friend-tree-title">Ek hi jad se.<br /><em>Har apni direction.</em></h3></div>
      <p>Sakura-jaisi phaili shaakhein, safed heartwood, surkh Godswood leaves, aur jadon ke paas nam mitti—har scroll par ek dost ki shaakh. Naam sirf confirmed list se; chehre se koi pehchaan guess nahi.</p>
    </div>
    <section className="friend-tree-scroll" id="friend-tree" ref={section} aria-labelledby="friend-tree-title">
    <div className="friend-tree-stage">
      <canvas ref={canvas} className="friend-tree-webgl" aria-hidden="true" />
      <div className="friend-tree-header"><span>SAKURA FORM · RED HEART-TREE LEAVES</span><div className="friend-tree-controls"><span>SCROLL TO ROTATE · MEET THE GANG</span><button type="button" className="friend-tree-motion-toggle" aria-pressed={rotationEnabled} onClick={() => { playSfx('tap'); setRotationEnabled(value => !value); }}>{rotationEnabled ? 'PAUSE ROTATION' : 'START ROTATION'}</button></div></div>
      {activeFriend && <div key={activeFriend.slug} className="friend-tree-friend-card" aria-live="polite">
        <div className="friend-tree-friend-meta"><span>YAAR {String(activeFriendIndex + 1).padStart(2, '0')} / {String(friends.length).padStart(2, '0')}</span><span>AUTO · SCROLL</span></div>
        <h4>{activeFriend.name}</h4>
        <p>{safeProfileNote}</p>
        <Link to={`/friends/${activeFriend.slug}`} onClick={() => playSfx('tap')}>Is dost ka page kholo <span aria-hidden="true">↗</span></Link>
      </div>}
      <div className="friend-tree-bottom"><div className="friend-tree-progress"><span style={{ width: `${friends.length ? (activeFriendIndex + 1) / friends.length * 100 : 0}%` }} /></div><span>YAAR {String(activeFriendIndex + 1).padStart(2, '0')} / {String(friends.length).padStart(2, '0')} · SCROLL PAR AGLE DOST</span></div>
      <div className="tree-webgl-fallback-message">WebGL is unavailable here—friend names are still below.</div>
    </div>
    </section>
  </>;
}
