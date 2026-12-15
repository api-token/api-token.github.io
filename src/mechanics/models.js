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
const bevelSize = 0.14;
const curveSegments = 16;
// Three.js samples a full circle with twice curveSegments edges. Size the
// polygon so even the midpoint of each beveled edge clears the nominal bore.
const boreScale = 1 / Math.cos(Math.PI / (2 * curveSegments));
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
    hole.absarc(x, -z, (radius + bevelSize) * boreScale, 0, 2 * Math.PI, true);
    profile.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: h - 0.32,
    bevelSegments: 2,
    bevelThickness: 0.16,
    bevelSize,
    curveSegments,
  });
  const m = mesh(root, geo, mat, 0, y + 0.16, 0);
  m.rotation.x = -Math.PI / 2;
  return m;
}
// Stage carriages move separately on the bench.
function carriage(...meshes) {
  for (const m of meshes) m.userData.carriage = true;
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

function stageKnob(root, drive, shaft, z, r, d) {
  const first = root.children.length;
  const { y } = shaft.position;
  knurl(root, y, z, r, d);
  if (!drive) return;
  // A single index across the knurl and end face makes the spin visible
  // from above as well as along the screw.
  mesh(root, new THREE.BoxGeometry(1.2, 0.4, d), brass, 0, y + r, z);
  mesh(root, new THREE.BoxGeometry(1.2, r * 0.7, 0.2), brass, 0, y + r * 0.65, z + d / 2);
  shaft.userData.adjuster = { ...drive, y };
  for (const m of root.children.slice(first)) m.userData.adjuster = shaft.userData.adjuster;
}

function rotationIndex(root, height, rim, baseEdge, baseHeight, x = 0) {
  // A unique witness mark distinguishes quarter turns on symmetric plates.
  carriage(mesh(root, new THREE.BoxGeometry(1.3, 0.15, 3), brass, x, height, rim - 1.6));
  mesh(root, new THREE.BoxGeometry(1.3, 4, 0.4), brass, x, baseHeight - 2, baseEdge);
}

export function makePart(part, cad) {
  const root = new THREE.Group();
  const { kind, length: l, depth: d, center: h, axes = [] } = part;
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
  } else if (kind === 'platform') {
    // Schematic stage. Preserve the supplied screw pattern, top taps and
    // platform height even where the actuator housing isn't illustrated.
    const { bolts, sockets } = part;
    const points = [...bolts, ...sockets.map(({ x, z }) => [x, z])];
    const extent = (axis) => {
      const values = points.map((p) => p[axis]);
      const min = Math.min(...values),
        max = Math.max(...values);
      return [(min + max) / 2, Math.max(20, max - min + 15)];
    };
    const [x, w] = extent(0),
      [z, depth] = extent(1);
    const height = sockets[0].y;
    function layer(mat, inset, bottom, thickness, holes) {
      const m = plate(root, mat, w - inset, thickness, depth - inset, bottom, holes);
      m.position.x = x;
      m.position.z = z;
      return m;
    }
    layer(
      black,
      0,
      0,
      height * 0.42,
      bolts.map(([u, v]) => [u - x, v - z, 3.3]),
    );
    // Leave room under the tilting edges of a goniometer.
    const tilting = axes.some(({ axis }) => axis === 'pitch' || axis === 'roll');
    const bottom = height * (tilting ? 0.6 : 0.52);
    if (tilting)
      round(root, silver, Math.min(w, depth) * 0.22, height * 0.2, x, height * 0.52, z);
    else layer(silver, 5, height * 0.42, height * 0.1, []);
    carriage(
      layer(
        steelBlue,
        0,
        bottom,
        height - bottom,
        sockets.map((s) => [s.x - x, s.z - z, threads[s.type].diameter * 0.42]),
      ),
    );
    if (axes.some(({ axis }) => axis === 'yaw'))
      rotationIndex(root, height, z + depth / 2, z + depth / 2, height * 0.42, x);
    const lift = axes.find(({ axis }) => axis === 'y');
    if (lift) {
      // Keep the raised platform connected to its foot throughout travel.
      const stroke = lift.max + 1;
      carriage(round(root, steel, depth * 0.3, stroke, x, bottom - stroke / 2, z));
    }
  } else if (kind === 'fork') {
    // CF125 heel, screw slot and the two prongs that bear on the flange.
    for (const x of [-9, 9]) {
      mesh(root, new RoundedBoxGeometry(11, 9, 49, 2, 1), black, x, 7.5, 6);
      mesh(root, new RoundedBoxGeometry(6, 8, 26, 2, 1), black, x * 1.65, 8, 40);
    }
    for (const z of [-16, 25]) mesh(root, new RoundedBoxGeometry(13, 9, 6, 2, 1), black, 0, 7.5, z);
    mesh(root, new RoundedBoxGeometry(27, 4, 5, 2, 0.6), black, 0, 2, -16);
  } else if (kind === 'adapter') {
    const top = part.sockets[0];
    const r = part.diameter / 2;
    const pedestal = r > 10;
    const bore = top.thread ? 0 : threads[top.type].diameter * 0.42;
    turned(root, steel, [
      [bore, 0],
      [r - 0.25, 0],
      [r, 0.25],
      [r, l - 0.7],
      [r - (pedestal ? 2 : 0.3), l],
      [bore, l],
      [bore, 0],
    ]);
    if (top.thread) round(root, steelBlue, threads[top.thread].diameter / 2, 4, 0, l + 2, 0);
  } else if (kind === 'rod') {
    const r = part.rod === 'ER' ? 3 : 2;
    round(root, steel, r, l, l / 2, 0, 0).rotation.z = -Math.PI / 2;
    for (const x of [-1.15, l + 1.15])
      round(root, dark, 1.42, 2.3, x, 0, 0).rotation.z = -Math.PI / 2;
  } else if (kind === 'tube' && !part.thread) {
    const radii = {
      SM05: 6.795,
      SM1: 13.145,
      SM30: 15.25,
      'SM1.5': 19.495,
      SM2: 25.845,
      SM3: 38.545,
    };
    const r = part.diameter / 2;
    const [left, right] = part.sockets;
    const profile = (s) => {
      const outer = radii[s.thread];
      const x = s.x;
      const tip = x + Math.sign(x) * (s.thread === 'SM05' ? 2.032 : 3.048);
      return s.male
        ? [
            [outer - 1, tip],
            [outer, tip],
            [outer, x],
            [r, x],
          ]
        : [
            [outer, x],
            [r, x],
          ];
    };
    const points = [...profile(left), ...profile(right).reverse()];
    turned(root, black, [...points, points[0]]);
    root.children[0].rotation.z = -Math.PI / 2;
  } else if (kind === 'tube') {
    const r = part.diameter / 2,
      a = l / 2;
    const nose = part.sockets[0].male ? (part.thread === 'SM05' ? 2.032 : 3.048) : 0;
    const inner = r - (part.sleeved ? 4.5 : 2.6);
    turned(root, black, [
      [inner, -a - nose],
      [inner + 0.65, -a - nose],
      [inner + 0.65, -a],
      [r - 0.3, -a],
      [r, -a + 0.3],
      [r, a - 0.3],
      [r - 0.3, a],
      [inner, a],
      [inner, -a - nose],
    ]);
    root.children[0].rotation.z = -Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const x = a - 0.55 - i * 0.64;
      turned(root, steelBlue, [
        [inner - 0.08, x],
        [inner + 0.05, x - 0.19],
        [inner + 0.05, x + 0.19],
        [inner - 0.08, x],
      ]);
      root.children.at(-1).rotation.z = -Math.PI / 2;
    }
  } else if (kind === 'module') {
    // A plain housing along +X. The output window fills the front recess.
    const r = part.diameter / 2,
      a = l / 2;
    turned(root, black, [
      [0, -a],
      [r - 0.3, -a],
      [r, -a + 0.3],
      [r, a - 0.6],
      [r - 0.3, a - 0.3],
      [0, a - 0.3],
    ]);
    root.children[0].rotation.z = -Math.PI / 2;
    round(root, dark, 2.4, 8, -a - 4, 0, 0).rotation.z = Math.PI / 2;
    round(root, dark, 1.5, 20, -a - 18, 0, 0).rotation.z = Math.PI / 2;
  } else if (kind === 'trap') {
    // The body runs back from the entrance plate, faceOffset ahead of the tap.
    const { width, height, length, faceOffset } = part;
    plate(root, black, width, height, length, 0, []).position.z = faceOffset - length / 2;
    round(root, dark, part.opening / 2, 1, 0, part.center, faceOffset, true);
  } else if (kind === 'cubePlatform') {
    // The platform is square to the cube, at 45° to the mount's +X axis.
    plate(root, black, part.width, part.height, part.width, 0, [[0, 0, 1.7]]);
    root.rotation.y = Math.PI / 4;
  } else if (kind === 'rail') {
    const holes = part.pattern.offsets.map(([x]) => [x, 0, 3.35]);
    plate(root, black, l, 3.175, 19.05, 0, holes);
    plate(
      root,
      steelBlue,
      l,
      6.35,
      12.2,
      3.175,
      holes.map(([x]) => [x, 0, 5.15]),
    );
    for (const sign of [-1, 1]) {
      const side = mesh(
        root,
        new THREE.BoxGeometry(l, 7.25, 2.45),
        steelBlue,
        0,
        6.35,
        sign * 6.55,
      );
      side.rotation.x = (sign * Math.PI) / 6;
    }
  } else if (kind === 'carrier') {
    plate(
      root,
      black,
      l,
      9.525,
      25.4,
      0,
      part.sockets.map((s) => [s.x, s.z, s.threads ? 3.35 : 1.65]),
    );
    for (const z of [-10.9, 10.9])
      mesh(root, new THREE.BoxGeometry(l, 5.97, 3.6), black, 0, -2.985, z);
    round(root, steel, 2, 6, 0, 1, 15, true);
    knurl(root, 1, 20, 4.5, 5);
  } else if (kind === 'slotted') {
    const w = part.sockets[0].x;
    const holes = part.sockets.map((s) => [s.x - w, s.z, 3.35]);
    const m = plate(
      root,
      black,
      2 * w + 23,
      part.sockets[0].y,
      part.sockets.length === 1 ? 25 : 42,
      0,
      [...holes, [-w, 0, 3.5], [w, 0, 3.5]],
    );
    m.position.x = w;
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
      for (const spacing of [part.spacing ?? 30, part.outer].filter(Boolean))
        for (const x of [-1, 1])
          for (const y of [-1, 1]) {
            const half = spacing / 2;
            holes.push([x * half, y * half, half === 8 ? 2.01 : 3.01]);
          }
    const upright = (material, z) => {
      const m = plate(root, material, width - 2 * bevelSize, d, height - 2 * bevelSize, 0, holes);
      m.rotation.x = 0;
      m.position.set(0, height / 2, z - d / 2 + 0.16);
      return m;
    };
    upright(black, 0);
    if (style === 'kinematic') {
      carriage(upright(steelBlue, d + 2));
      const arm = width * 0.35;
      for (const sign of [-1, 1]) {
        const x = sign * arm;
        const y = height / 2 + x;
        const adjuster = { axis: sign > 0 ? 'tip' : 'tilt', x, y, arm };
        const r = width * 0.105;
        for (const piece of [
          round(root, brass, width * 0.045, d + 2, x, y, 1 - d / 2, true),
          round(root, steelBlue, r, d * 0.55, x, y, -d * 1.4, true),
          mesh(root, new THREE.BoxGeometry(r * 0.25, r, 0.2), silver, x, y + r / 2, -d * 1.675),
        ]) piece.userData.adjuster = adjuster;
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
      carriage(round(root, steel, r, 1, 0, height - 1.5, 0));
      carriage(round(root, steelBlue, r, 1, 0, height - 0.5, 0));
      for (const [x, z, radius] of holes) carriage(round(root, dark, radius, 0.1, x, height, z));
      rotationIndex(root, height, r, w / 2, height - 2);
      for (let i = 1; i < 72; i++) {
        const angle = (i * Math.PI) / 36;
        const tick = mesh(root, new THREE.BoxGeometry(0.18, 0.05, i % 6 ? 1 : 2), silver,
          (r - 1.2) * Math.sin(angle), height, (r - 1.2) * Math.cos(angle));
        tick.rotation.y = angle;
        carriage(tick);
      }
    } else {
      plate(root, black, w, 7, length, 0, bolts);
      plate(root, silver, w - 12, 3, length, 7, []);
      carriage(plate(root, steelBlue, w - 0.3, 10, length, 10, holes));
      const [drive] = axes;
      // Clear the base at full retraction and keep the shaft engaged at
      // full extension, including on the longer DTS50.
      const edge = length / 2, extension = drive?.max ?? 8;
      const shaft = round(root, steel, 2, extension * 2 + 4, 0, 8, edge + 1, true);
      stageKnob(root, drive, shaft, edge + extension + 8, 7, 12);
    }
  } else if (kind === 'stage') {
    plate(root, black, 29.7, 7.6, 29.7, 0, [[0, 0, 1.65]]);
    plate(root, steelBlue, 19, 1, 28, 7.6, []);
    carriage(
      plate(
        root,
        black,
        29.7,
        6.64,
        29.7,
        8.6,
        part.sockets.map((p) => [p.x, p.z, p.type === 'M4' ? 1.7 : 1.3]),
      ),
    );
    mesh(root, new RoundedBoxGeometry(14, 11, 8, 2, 0.5), black, 0, 6, 19);
    round(root, brass, 3.6, 6, 0, 6, 25, true);
    const shaft = round(root, steel, 2.3, 12, 0, 6, axes.length ? 30 : 32, true);
    stageKnob(root, axes[0], shaft, 39, 5, 9);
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
