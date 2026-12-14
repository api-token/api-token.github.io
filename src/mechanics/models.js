import { threads } from './joints.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const metal = (color, metalness = 0.67, roughness = 0.32) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide });
const black = metal(0x30353b),
  steel = metal(0xb2bbc4, 0.8, 0.23),
  silver = metal(0x8b949e, 0.63, 0.39);
const dark = metal(0x10141a, 0.33, 0.48),
  brass = metal(0xcda361);
const steelBlue = metal(0x4c5867);

function mesh(root, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  root.add(m);
  return m;
}
function round(root, mat, r, h, x, y, z, horizontal = false) {
  const m = mesh(root, new THREE.CylinderGeometry(r, r, h, 48), mat, x, y, z);
  if (horizontal) m.rotation.x = Math.PI / 2;
  return m;
}
function turned(root, mat, points, y = 0, z = 0, horizontal = false) {
  const geometry = new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    80,
  );
  const m = mesh(root, geometry, mat, 0, y, z);
  if (horizontal) m.rotation.x = Math.PI / 2;
}
function plate(root, mat, w, h, d, y, holes) {
  const profile = new THREE.Shape();
  const a = w / 2,
    b = d / 2,
    r = Math.min(a, b) * 0.065;
  profile.moveTo(-a + r, -b);
  profile.lineTo(a - r, -b);
  profile.quadraticCurveTo(a, -b, a, -b + r);
  profile.lineTo(a, b - r);
  profile.quadraticCurveTo(a, b, a - r, b);
  profile.lineTo(-a + r, b);
  profile.quadraticCurveTo(-a, b, -a, b - r);
  profile.lineTo(-a, -b + r);
  profile.quadraticCurveTo(-a, -b, -a + r, -b);
  for (const [x, z, radius] of holes) {
    const hole = new THREE.Path();
    hole.absarc(x, -z, radius, 0, 2 * Math.PI, true);
    profile.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: h - 0.32,
    bevelSegments: 2,
    bevelThickness: 0.16,
    bevelSize: 0.14,
    curveSegments: 16,
  });
  const m = mesh(root, geo, mat, 0, y + 0.16, 0);
  m.rotation.x = -Math.PI / 2;
  return m;
}
function knurl(root, y, z, r, d) {
  round(root, black, r, d, 0, y, z, true);
  for (let i = 0; i < 40; i++) {
    const a = (i * Math.PI) / 20;
    const m = mesh(
      root,
      new THREE.BoxGeometry(0.32, 0.26, d - 0.6),
      steelBlue,
      r * Math.sin(a),
      y + r * Math.cos(a),
      z,
    );
    m.rotation.z = -a;
  }
}

export function makePart(part, cad) {
  const root = new THREE.Group();
  const { kind, length: l, depth: d, center: h } = part;
  if (cad) {
    const material = kind === 'board' ? silver : kind === 'post' ? steel : black;
    const m = mesh(root, cad.geometry, cad.material ?? material);
    m.position.fromArray(cad.origin).negate();
    if (part.rotation) root.quaternion.copy(part.rotation);
  } else if (kind === 'board') {
    const taps = part.sockets.map((s) => [s.x, s.z, 2.65]);
    const s = part.pitch;
    const bolts = [
      [-2 * s, s],
      [2 * s, s],
      [-2 * s, -s],
      [2 * s, -s],
    ];
    plate(root, silver, 6 * s, 6.5, 4 * s, -12.7, [...taps, ...bolts.map(([x, z]) => [x, z, 3.3])]);
    plate(root, silver, 6 * s, 6.2, 4 * s, -6.2, [...taps, ...bolts.map(([x, z]) => [x, z, 5.5])]);
  } else if (kind === 'pillar' || kind === 'flexure') {
    const sleeve = kind === 'flexure';
    const r = sleeve ? 18.87 : part.diameter / 2;
    const bottom = threads[part.base].diameter * 0.42;
    const top = sleeve ? 12.75 : threads[part.sockets[0].type].diameter * 0.42;
    const shoulder = sleeve ? l - d : l / 2;
    turned(root, sleeve ? black : steel, [
      [bottom, 0],
      [r - 0.5, 0],
      [r, 0.5],
      [r, l - 0.5],
      [r - 0.5, l],
      [top, l],
      [top, shoulder],
      [bottom, shoulder],
      [bottom, 0],
    ]);
    if (sleeve) {
      const y = l - part.sockets[0].minimum;
      round(root, steel, 3.5, 4, 0, y, r, true);
      round(root, dark, 1.6, 0.2, 0, y, r + 2, true);
    }
  } else if (kind === 'upright') {
    const { width, height, bore, style } = part;
    const holes = bore ? [[0, height / 2 - h, bore / 2]] : [];
    if (style === 'cage')
      for (const x of [-15, 15]) for (const y of [-15, 15]) holes.push([x, y, 3.01]);
    const upright = (material, z) => {
      // The 0.14 mm bevel grows each edge of the extruded profile.
      const m = plate(root, material, width - 0.28, d, height - 0.28, 0, holes);
      m.rotation.x = 0;
      m.position.set(0, height / 2, z - d / 2 + 0.16);
    };
    upright(black, 0);
    if (style === 'kinematic') {
      upright(steelBlue, d + 2);
      const step = width * 0.35;
      for (const sign of [-1, 1]) {
        round(root, steel, width * 0.045, d, sign * step, height / 2 + sign * step, -d, true);
        round(
          root,
          steelBlue,
          width * 0.105,
          d * 0.55,
          sign * step,
          height / 2 + sign * step,
          -d * 1.4,
          true,
        );
      }
    }
  } else if (kind === 'holder') {
    turned(root, black, [
      [2.6, 0],
      [12, 0],
      [12.5, 0.5],
      [12.5, l - 1],
      [11.5, l],
      [7, l],
      [6.4, l - 0.6],
      [6.4, l - d],
      [2.6, l - d],
      [2.6, 0],
    ]);
    round(root, steel, 3, 6, 0, l - 8, 12, true);
    knurl(root, l - 8, 17, 7.2, 7);
    mesh(root, new THREE.CylinderGeometry(2.8, 2.8, 0.2, 6), dark, 0, l - 8, 20.5).rotation.x = Math.PI / 2;
  } else if (kind === 'post') {
    turned(root, steel, [
      [2.6, 0],
      [5.9, 0],
      [6.34, 0.5],
      [6.34, l - 0.5],
      [5.85, l],
      [1.7, l],
      [1.7, 7],
      [2.6, 7],
      [2.6, 0],
    ]);
    round(root, steelBlue, 2, 5, 0, l + 2.5, 0);
    for (const z of [-6.3, 6.3]) round(root, dark, 1.6, 0.2, 0, l - 10, z, true);
  } else if (part.pattern) {
    const rotating = part.pattern.clearance < 7;
    const height = part.sockets[0].y;
    const half = part.pattern.spacing / 2;
    const w = rotating ? (half > 20 ? 62.23 : 38.1) : 68;
    const length = rotating ? w : part.sockets.length === 17 ? 95 : 75;
    const bolts = [-half, half].flatMap((x) =>
      [-half, half].map((z) => [x, z, part.pattern.clearance / 2]));
    const holes = part.sockets.map((s) => [s.x, s.z, threads[s.type].diameter / 2]);
    if (rotating) {
      const r = half > 20 ? 26.4 : 12.7;
      plate(root, black, w, height - 2, w, 0, bolts);
      round(root, steel, r, 1, 0, height - 1.5, 0);
      round(root, steelBlue, r, 1, 0, height - 0.5, 0);
      for (const [x, z, radius] of holes) round(root, dark, radius, 0.1, x, height, z);
      for (let i = 0; i < 72; i++) {
        const angle = (i * Math.PI) / 36;
        const tick = mesh(root, new THREE.BoxGeometry(0.18, 0.05, i % 6 ? 1 : 2), silver,
          (r - 1.2) * Math.sin(angle), height, (r - 1.2) * Math.cos(angle));
        tick.rotation.y = angle;
      }
    } else {
      plate(root, black, w, 7, length, 0, bolts);
      plate(root, silver, w - 12, 3, length, 7, []);
      plate(root, steelBlue, w - 0.3, 10, length, 10, holes);
      round(root, steel, 3, 12, 0, 8, length / 2 + 6, true);
      knurl(root, 8, length / 2 + 16, 7, 12);
    }
  } else if (kind === 'stage') {
    plate(root, black, 29.7, 7.6, 29.7, 0, [[0, 0, 1.65]]);
    plate(root, steelBlue, 19, 1, 28, 7.6, []);
    plate(
      root,
      black,
      29.7,
      6.64,
      29.7,
      8.6,
      part.sockets.map((p) => [p.x, p.z, p.type === 'M4' ? 1.7 : 1.3]),
    );
    mesh(root, new RoundedBoxGeometry(14, 11, 8, 2, 0.5), black, 0, 6, 19);
    round(root, brass, 3.6, 6, 0, 6, 25, true);
    round(root, steel, 2.3, 12, 0, 6, 32, true);
    knurl(root, 6, 39, 5, 9);
  } else if (kind === 'mount') {
    const r = part.diameter / 2,
      a = part.aperture / 2 - 0.75;
    turned(
      root,
      black,
      [
        [a, -d / 2],
        [r - 0.4, -d / 2],
        [r, -d / 2 + 0.4],
        [r, d / 2 - 0.4],
        [r - 0.4, d / 2],
        [a + 0.9, d / 2],
        [a + 0.9, -d / 2 + 1],
        [a, -d / 2 + 1],
        [a, -d / 2],
      ],
      h,
      0,
      true,
    );
    turned(
      root,
      steelBlue,
      [
        [a, 0],
        [a + 1, 0],
        [a + 1, 1.3],
        [a, 1.3],
        [a, 0],
      ],
      h,
      d / 2 - 2,
      true,
    );
    mesh(root, new RoundedBoxGeometry(10, h - r + 2, d, 2, 0.45), black, 0, (h - r + 2) / 2, 0);
  }
  return root;
}

export function screwFor(item) {
  const root = new THREE.Group();
  const { diameter: d, length: l, pitch } = threads[item.seat.type];
  round(root, steel, d * 0.42, l, 0, 0, 0);
  const points = [];
  for (let i = 0; i <= (l / pitch) * 20; i++) {
    const a = (i * Math.PI) / 10;
    points.push(new THREE.Vector3(d * 0.45 * Math.cos(a), (i * pitch) / 20 - l / 2, d * 0.45 * Math.sin(a)));
  }
  mesh(
    root,
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length, pitch * 0.13, 5),
    steelBlue,
  );
  mesh(root, new THREE.CylinderGeometry(d * 0.23, d * 0.23, 0.15, 6), dark, 0, l / 2, 0);
  return root;
}
