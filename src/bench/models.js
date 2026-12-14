import * as THREE from 'three';
import { catalog as files, readModel } from '../mechanics/library.js';
import { makePart } from '../mechanics/models.js';
import { mounts } from './mounts.js';
import { categorize } from './categories.js';

// The public site can assemble the common hardware without distributing
// STEP files. Local meshes always take precedence over these illustrations.
const illustrated = Object.keys(mounts).filter((code) => {
  const part = mounts[code];
  if (part.kind === 'stage') return true;
  return /^(?:PH|TR|LMR)[.\d]+(?:\/M)?$/.test(code);
});

export function benchCatalog() {
  const catalog = new Map();
  for (const code of illustrated)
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
  if (files.has(code) || !illustrated.includes(code)) return readModel(code, options);
  const part = mounts[code];
  const root = makePart(part);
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
