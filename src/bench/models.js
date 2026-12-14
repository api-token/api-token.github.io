import * as THREE from 'three';
import { catalog as files, readModel } from '../mechanics/library.js';
import { makePart } from '../mechanics/models.js';
import { mounts } from './mounts.js';
import { categorize } from './categories.js';

// The public site can assemble the common hardware without distributing
// STEP files. Local meshes always take precedence over these illustrations.
const illustrated = new Map();
for (const [code, part] of Object.entries(mounts)) {
  if (part.kind === 'stage' || /^(?:PH|TR|LMR)[.\d]+(?:\/M)?$/.test(code))
    illustrated.set(code, part);
  if (part.shaft || /^P[.\d]+(?:\/M)?$/.test(code)) {
    const diameter =
      part.shaft === 'TR' ? 12.7 : part.shaft === 'RS' ? (code.endsWith('/M') ? 25 : 25.4) : 37.74;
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
  for (const code of ['CP01', 'CP02', 'CP02T', 'CP31', 'CP32', 'CP33', 'CP33T']) {
    const bore = ['CP01', 'CP31'].includes(code) ? 0 : code === 'CP32' ? 11.049 : 22.9108;
    plate(code + suffix, 40.64, 40.64, 20.32, code.endsWith('T') ? 12.7 : 8.89, bore, 'cage');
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

export function benchCatalog() {
  const catalog = new Map();
  for (const code of illustrated.keys())
    catalog.set(code, { title: mounts[code].name, illustrated: true });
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

export async function readBenchModel(code, options) {
  if (files.has(code) || !illustrated.has(code)) return readModel(code, options);
  const part = mounts[code];
  const root = makePart(illustrated.get(code));
  root.updateMatrixWorld();
  // Flatten the illustration once so it shares the single-mesh preview,
  // picking and disposal path used for imported models.
  const position = [],
    color = [];
  const v = new THREE.Vector3();
  for (const mesh of root.children) {
    const { attributes, index } = mesh.geometry;
    const n = index?.count ?? attributes.position.count;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(attributes.position, index ? index.getX(i) : i).applyMatrix4(
        mesh.matrixWorld,
      );
      position.push(v.x, v.y, v.z);
      mesh.material.color.toArray(color, color.length);
    }
    mesh.geometry.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  return {
    geometry,
    material: finish,
    origin: [0, 0, 0],
    illustrated: true,
    info: { code, title: part.name, min: min.toArray(), max: max.toArray() },
  };
}
