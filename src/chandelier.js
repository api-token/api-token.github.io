import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const brass = 0xe4a153;
const gilt = 0xffd78a;
const patina = 0x704025;

function finish(geometry, hex) {
  const color = new THREE.Color(hex);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function turn(profile, color, segments = 16) {
  const points = profile.map(([radius, height]) => new THREE.Vector2(radius, height));
  return finish(new THREE.LatheGeometry(points, segments), color);
}

function unitFitting() {
  const parts = [
    turn([[0.69, 0.65], [1.01, 0.61], [1.05, 0.64], [1.04, 0.69], [0.96, 0.72]], gilt),
    turn([[0.96, 0.72], [0.81, 0.78], [0.65, 0.95], [0.6, 1.09], [0.47, 1.14]], patina),
    turn([
      [0.47, 1.14], [0.53, 1.15], [0.53, 1.21], [0.36, 1.24],
      [0.24, 1.33], [0.29, 1.39], [0.29, 1.43], [0.09, 1.43],
    ], brass),
    turn([[0.08, -1.38], [0.17, -1.33], [0.15, -1.23], [0.26, -1.19], [0.26, -1.13]], gilt, 12),
    turn([[0.26, -1.13], [0.23, -1.08], [0.36, -0.99], [0.45, -0.94], [0.44, -0.87]], brass),
  ];
  const meridian = new THREE.TorusGeometry(1.014, 0.023, 4, 8, 2.04).rotateZ(-1.2);
  const flute = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, 0.69, 1.01), new THREE.Vector3(0, 0.78, 0.75),
    new THREE.Vector3(0, 0.95, 0.65), new THREE.Vector3(0, 1.15, 0.52),
  );
  const rib = new THREE.TubeGeometry(flute, 3, 0.028, 4);
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    parts.push(finish(meridian.clone().rotateY(angle - Math.PI / 2), brass));
    parts.push(finish(rib.clone().rotateY(angle), gilt));
  }
  return mergeGeometries(parts);
}

function arm(reach) {
  const point = (fraction, height) => new THREE.Vector3(fraction * reach, height, 0);
  const arch = new THREE.CubicBezierCurve3(
    point(0.05, 3.72), point(0.29, 4.11), point(0.84, 3.97), point(1, 3.51),
  );
  const scroll = new THREE.CatmullRomCurve3([
    arch.getPoint(0.76), point(0.715, 3.695), point(0.63, 3.555),
    point(0.545, 3.54), point(0.515, 3.625), point(0.55, 3.685),
    point(0.582, 3.649), point(0.57, 3.607),
  ]);
  const tip = scroll.getPoint(1);
  return mergeGeometries([
    finish(new THREE.TubeGeometry(arch, 15, 0.024, 6), brass),
    finish(new THREE.TubeGeometry(scroll, 24, 0.012, 5), gilt),
    finish(new THREE.SphereGeometry(0.023, 6, 4).translate(tip.x, tip.y, tip.z), brass),
    turn([
      [0.015, 3.388], [0.054, 3.41], [0.061, 3.434], [0.052, 3.49],
      [0.062, 3.532], [0.052, 3.551], [0.016, 3.564],
    ], gilt, 12).translate(reach, 0, 0),
  ]);
}

function spindle() {
  const parts = [
    turn([[0.05, 4.06], [0.105, 4.08], [0.12, 4.12], [0.23, 4.17], [0.32, 4.185], [0.32, 4.205]], brass, 24),
    turn([[0.185, 4.145], [0.196, 4.15], [0.195, 4.165], [0.17, 4.17]], patina, 24),
    turn([[0.3, 4.183], [0.345, 4.185], [0.35, 4.2], [0.345, 4.212]], gilt, 24),
    turn([
      [0.068, 3.51], [0.108, 3.55], [0.083, 3.6], [0.088, 3.65],
      [0.144, 3.71], [0.15, 3.746], [0.112, 3.794], [0.062, 3.825],
    ], patina, 24),
    turn([[0.13, 3.69], [0.153, 3.704], [0.153, 3.72], [0.14, 3.73]], gilt, 24),
    turn([[0.062, 3.825], [0.096, 3.835], [0.098, 3.86], [0.035, 3.873]], brass, 24),
  ];
  for (let i = 0; i < 3; i++) {
    const link = new THREE.TorusGeometry(0.059, 0.01, 5, 12)
      .rotateY(Math.PI / 4 + i * Math.PI / 2)
      .translate(0, 3.89 + i * 0.08, 0);
    parts.push(finish(link, gilt));
  }
  return mergeGeometries(parts);
}

function cutCrystal() {
  const sides = 8;
  const profile = [
    new THREE.Vector2(0, -2.08),
    new THREE.Vector2(0.205, -1.87),
    new THREE.Vector2(0.21, -1.77),
    new THREE.Vector2(0.125, -1.48),
    new THREE.Vector2(0.06, -1.31),
  ];
  const drop = new THREE.LatheGeometry(profile, sides);
  const positions = drop.attributes.position;
  const halfFacet = new THREE.Matrix4().makeRotationY(Math.PI / sides);
  const shoulder = new THREE.Vector3();
  for (let i = 2; i < positions.count; i += profile.length) {
    shoulder.fromBufferAttribute(positions, i).applyMatrix4(halfFacet);
    positions.setXYZ(i, shoulder.x, shoulder.y, shoulder.z);
  }
  return drop;
}

export function addChandelierDetails(scene, glows) {
  const lamps = [];
  for (let i = 0; i < glows.length; i += 4) {
    const [x, y, z, radius] = glows.slice(i, i + 4);
    if (y > 3) lamps.push({ x, y, z, radius });
  }
  const outer = lamps.filter(({ x, z }) => x !== 0 || z !== 0);

  const metal = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.78, roughness: 0.235, envMapIntensity: 1.4,
  });
  const arms = new THREE.InstancedMesh(arm(Math.hypot(outer[0].x, outer[0].z)), metal, outer.length);
  outer.forEach(({ x, z }, i) => {
    arms.setMatrixAt(i, new THREE.Matrix4().makeRotationY(Math.atan2(-z, x)));
  });

  const fittings = new THREE.InstancedMesh(unitFitting(), metal, lamps.length);
  const crystal = new THREE.MeshStandardMaterial({
    color: 0x65d9ff,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
    flatShading: true,
    metalness: 0.58,
    roughness: 0.045,
    envMapIntensity: 3.2,
  });
  const jewels = new THREE.InstancedMesh(cutCrystal(), crystal, lamps.length);
  lamps.forEach(({ x, y, z, radius }, i) => {
    const matrix = new THREE.Matrix4().makeScale(radius, radius, radius).setPosition(x, y, z);
    fittings.setMatrixAt(i, matrix);
    jewels.setMatrixAt(i, matrix);
  });
  scene.add(new THREE.Mesh(spindle(), metal), arms, fittings, jewels);
}
