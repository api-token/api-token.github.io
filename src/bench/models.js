import * as THREE from 'three';
import { datum } from '../mechanics/cad.js';
import { catalog as files, readModel } from '../mechanics/library.js';
import { makePart } from '../mechanics/models.js';
import { mounts, stack } from './mounts.js';
import { addOpticalHead } from './opticalHeads.js';
import { stageMounts } from './stageMounts.js';
import { motions } from './travel.js';
import { categorize } from './categories.js';
import { fittedModel } from './fittedModel.js';

// Common hardware remains available while the catalog loads or if it is offline.
const illustrated = new Map();
for (const [code, part] of Object.entries(mounts)) {
  if (
    /^(?:MS1|DTS25|DTS50|RP01|RP005)(?:\/M)?$/.test(code) ||
    /^(?:PH|TR|LMR)[.\d]+(?:\/M)?$/.test(code)
  )
    illustrated.set(code, part);
  if (code === 'CF125') illustrated.set(code, { ...part, kind: 'fork' });
  if (/^(?:BE1(?:\/M)?|A[SI](?:6M|25E|4M|8E)(?:4M|8E|6M|25E))$/.test(code))
    illustrated.set(code, { ...part, diameter: code.startsWith('BE') ? 31.75 : 10.16 });
  if (stageMounts[code]) {
    const half = part.pattern?.spacing / 2;
    const bolts =
      part.pattern?.offsets ??
      (half ? [-half, half].flatMap((x) => [-half, half].map((z) => [x, z])) : []);
    illustrated.set(code, { ...part, kind: 'platform', bolts });
  }
  if (part.kind === 'tube' && part.head === 'laser')
    illustrated.set(code, { ...part, kind: 'module' });
  else if (
    part.kind === 'tube' ||
    ['rod', 'rail'].includes(part.kind) ||
    (part.kind === 'carrier' && !part.cage)
  )
    illustrated.set(code, part);
  if (/^BSH1(?:\/M)?$/.test(code))
    illustrated.set(code, { ...part, kind: 'cubePlatform', width: 38.1, height: 8.255 });
  if (/^BA[12](?:\/M)?$/.test(code)) illustrated.set(code, { ...part, kind: 'slotted' });
  if (code === 'MB1015/M' || code === 'MB4') illustrated.set(code, { ...part, kind: 'board' });
  if (part.shaft || /^P[.\d]+(?:\/M)?$/.test(code)) {
    const defaultDiameter =
      part.shaft === 'TR' ? 12.7 : part.shaft === 'RS' ? (code.endsWith('/M') ? 25 : 25.4) : 37.74;
    const diameter = part.footRadius ? part.footRadius * 2 : defaultDiameter;
    illustrated.set(code, { ...part, kind: 'pillar', diameter });
  }
  if (code.startsWith('RSHT')) illustrated.set(code, { ...part, kind: 'flexure' });
}

// Dimensions of the illustrations in the mounting frame, in mm. The
// openings here are drawn only and don't add simulated optical functions.
function plate(code, width, height, center, depth, bore, style) {
  illustrated.set(code, { kind: 'upright', width, height, center, depth, bore, style });
}
for (const suffix of ['', '/M']) {
  for (const sku of ['SP05', 'SP15', 'LCP02', 'LCP33']) {
    const code = sku + suffix;
    const { cage, secondCage } = mounts[code];
    const small = cage.spacing === 16;
    const size = small ? 40.64 : 70.612;
    illustrated.set(code, {
      kind: 'upright',
      width: size,
      height: size,
      center: size / 2,
      depth: cage.depth,
      bore: small ? 13.59 : 26.29,
      style: 'cage',
      spacing: cage.spacing,
      outer: secondCage.spacing,
    });
  }
  for (const code of ['CP01', 'CP02', 'CP02T', 'CP31', 'CP32', 'CP33', 'CP33T']) {
    const bore = ['CP01', 'CP31'].includes(code) ? 0 : code === 'CP32' ? 11.049 : 22.9108;
    plate(code + suffix, 40.64, 40.64, 20.32, code.endsWith('T') ? 12.7 : 8.89, bore, 'cage');
  }
  for (const code of [
    'LCP01',
    'LCP01T',
    'LCP03',
    'LCP31',
    'LCP34',
    'LCP34T',
    'CP11',
    'CP45',
    'CP45T',
    'SP06',
    'SP06T',
  ]) {
    const { cage, sockets } = mounts[code + suffix];
    const thread = sockets.find((s) => s.type === 'thread')?.thread;
    const bore = { SM05: 13.59, SM1: 26.29, SM2: 51.69 }[thread] ?? 0;
    const size = cage.y * 2;
    illustrated.set(code + suffix, {
      kind: 'upright',
      width: size,
      height: size,
      center: cage.y,
      depth: cage.depth,
      bore,
      style: 'cage',
      spacing: cage.spacing,
    });
  }
  for (const [thread, diameter] of [
    ['SM05', 17.78],
    ['SM1', 30.48],
    ['SM1.5', 43.18],
    ['SM2', 55.88],
    ['SM30', 35],
    ['SM3', 81.28],
  ]) {
    const code = thread + 'RC' + suffix;
    const [socket] = mounts[code].sockets;
    plate(code, diameter + 5, socket.y + diameter / 2 + 3, socket.y, socket.width, diameter);
  }
  plate('FMP05' + suffix, 16.002, 26.416, 16.129, 6.35, 10.414);
  plate('FMP1' + suffix, 31.496, 39.878, 22.098, 6.35, 23.876);
  plate('FMP2' + suffix, 55.575, 66.827, 34.925, 10.16, 47.752);
  plate('KM05' + suffix, 29.464, 29.464, 14.732, 7.9, 11.938, 'kinematic');
}
plate('KM200', 77.47, 77.47, 39.624, 13.5, 49.276, 'kinematic');
plate('POLARIS-K1', 50.8, 50.8, 24.765, 14, 23.5, 'kinematic');
for (const code of ['KM100', 'KS1']) {
  // Two plates separated by 2 mm. Keep the front face at the modeled offset.
  const { diameter, center, faceOffset } = mounts[code];
  plate(code, diameter, diameter, center, (faceOffset - 2) / 1.5, 23.876, 'kinematic');
}
// Offline, the BT610/M is its 40 × 50 × 107.29 mm body behind the Ø11 mm entrance.
illustrated.set('BT610/M', {
  ...mounts['BT610/M'],
  kind: 'trap',
  width: 40,
  height: 50,
  length: 107.29,
  opening: 11,
});
// None has a hosted model. The optical head drawing is the part.
for (const code of ['DET36A2', 'EO-PM-NR-C1', 'BS013', 'PBS251'])
  illustrated.set(code, { ...mounts[code], kind: 'head' });

export function benchCatalog() {
  const catalog = new Map();
  for (const code of illustrated.keys())
    catalog.set(code, {
      title: mounts[code].name,
      illustrated: true,
      category: mounts[code].head
        ? 'optics'
        : mounts[code].kind === 'stage'
          ? 'stages'
          : mounts[code].kind === 'tube'
            ? 'cage'
            : undefined,
    });
  for (const [code, entry] of files) catalog.set(code, entry);
  for (const [code, entry] of catalog) entry.category ??= categorize(code, entry);
  return catalog;
}

const finish = new THREE.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.65,
  roughness: 0.32,
  side: THREE.DoubleSide,
  flatShading: true,
});

export function previewRotation({ info: { code }, illustrated }) {
  if (illustrated) return;
  if (code === 'KM100') return [-90, 0, 0];
  const part = mounts[code];
  return part?.rotationXYZ ?? (part?.rotateX ? [part.rotateX, 0, 0] : undefined);
}

export async function readBenchModel(code, options) {
  if (!files.has(code) && illustrated.has(code)) return illustratedModel(code);
  const model = await readModel(code, options);
  const fitted = model && fittedModel(model, mounts[code]);
  if (fitted) model.fitted = fitted;
  return model;
}

// STEP imports have a single rigid mesh. Keep it for the catalog preview,
// and use the articulated model on the bench when the SKU has one.
export function prepareBenchModel(code, model) {
  const part = mounts[code];
  if (part && part.kind !== 'board' && !model.illustrated) model.origin = datum(part, model.info);
  if (model.articulated || model.illustrated || !illustrated.has(code) || !motions(code).length)
    return;
  model.articulated = illustratedModel(code);
  model.geometry.addEventListener('dispose', () => model.articulated.geometry.dispose());
}

// Copy the head's meshes without the printed marks, which need their texture.
function headDrawing(code) {
  const root = new THREE.Group();
  const cad = { codes: [code] };
  addOpticalHead(root, { type: mounts[code].head, cad }, stack(cad));
  for (const mesh of [...root.children]) {
    if (mesh.material.map) root.remove(mesh);
    else mesh.geometry = mesh.geometry.clone();
  }
  return root;
}

function illustratedModel(code) {
  const part = mounts[code];
  const axes = motions(code);
  const root =
    illustrated.get(code).kind === 'head'
      ? headDrawing(code)
      : makePart({ ...illustrated.get(code), axes });
  root.updateMatrixWorld();
  // Flatten the illustration once so it shares the single-mesh preview,
  // picking and disposal path used for imported models. A stage also keeps
  // its carriage and any illustrated drive screws separate for the bench.
  const v = new THREE.Vector3();
  function flatten(meshes) {
    const position = [],
      color = [];
    for (const mesh of meshes) {
      const { attributes, index } = mesh.geometry;
      const n = index?.count ?? attributes.position.count;
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(attributes.position, index ? index.getX(i) : i).applyMatrix4(
          mesh.matrixWorld,
        );
        position.push(v.x, v.y, v.z);
        mesh.material.color.toArray(color, color.length);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geometry.computeBoundingBox();
    return geometry;
  }
  const geometry = flatten(root.children);
  let stage;
  if (axes.length) {
    const fixed = [],
      moving = [],
      screws = new Map();
    for (const mesh of root.children) {
      const { carriage, adjuster } = mesh.userData;
      if (adjuster) {
        if (!screws.has(adjuster)) screws.set(adjuster, []);
        screws.get(adjuster).push(mesh);
      } else (carriage ? moving : fixed).push(mesh);
    }
    const adjusters = Array.from(screws, ([{ axis, x = 0, y, min, max, arm }, meshes]) => ({
      axis,
      geometry: flatten(meshes),
      pose(mesh, travel) {
        const value = travel?.[axis] ?? 0;
        const advance = arm ? -2 * x * Math.tan(THREE.MathUtils.degToRad(value)) : value;
        const spin = arm
          ? (2 * Math.PI * advance) / (25.4 / 80)
          : (3 * Math.PI * advance) / (max - min);
        mesh
          .translateX(x)
          .translateY(y)
          .rotateZ(spin)
          .translateY(-y)
          .translateX(-x)
          .translateZ(advance);
      },
    }));
    stage = { fixed: flatten(fixed), carriage: flatten(moving), adjusters };
    const profile = illustrated.get(code);
    if (profile.style === 'kinematic') {
      const arm = profile.width * 0.35;
      const pivot = new THREE.Vector3(arm, profile.height / 2 - arm, 1);
      stage.swing = (mesh, { tip = 0, tilt = 0 } = {}) => {
        const rotation = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(-THREE.MathUtils.degToRad(tip), THREE.MathUtils.degToRad(tilt), 0, 'YXZ'),
        );
        const shift = pivot.clone().negate().applyQuaternion(rotation).add(pivot);
        mesh.position.add(shift.applyQuaternion(mesh.quaternion));
        mesh.quaternion.multiply(rotation);
      };
    }
    geometry.addEventListener('dispose', () => {
      stage.fixed.dispose();
      stage.carriage.dispose();
      for (const screw of adjusters) screw.geometry.dispose();
    });
  }
  for (const mesh of root.children) mesh.geometry.dispose();
  const { min, max } = geometry.boundingBox;
  return {
    geometry,
    stage,
    material: finish,
    origin: [
      0,
      part.kind === 'breadboard'
        ? -12.7
        : part.secondCage
          ? illustrated.get(code).center - part.cage.y
          : 0,
      0,
    ],
    illustrated: true,
    info: { code, title: part.name, min: min.toArray(), max: max.toArray() },
  };
}
