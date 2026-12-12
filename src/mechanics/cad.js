import * as THREE from 'three';
import { threads } from './joints.js';

const vector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

export async function decodeModel(blob) {
  const stream = blob.stream().pipeThrough(new DecompressionStream('gzip'));
  const blocks = [];
  let size = 0;
  for await (const block of stream) {
    size += block.length;
    if (size > 128 * 1024 * 1024) throw Error('This mesh exceeds the 128 MB viewer limit.');
    blocks.push(block);
  }
  const bytes = new Uint8Array(await new Blob(blocks).arrayBuffer());
  const line = bytes.indexOf(10);
  if (line <= 0 || line === size - 1 || (size - line - 1) % 36) throw Error('Invalid CAD mesh.');
  const info = JSON.parse(new TextDecoder().decode(bytes.subarray(0, line)));
  if (
    !vector(info.min) ||
    !vector(info.max) ||
    !Array.isArray(info.bodies) ||
    !info.bodies.every((body) => vector(body.min) && vector(body.max)) ||
    !Array.isArray(info.bores) ||
    !info.bores.every((b) => vector(b.a) && vector(b.b) && Number.isFinite(b.d))
  )
    throw Error('Invalid CAD dimensions.');
  const vertices = new Float32Array(bytes.buffer.slice(line + 1));
  if (!vertices.every(Number.isFinite)) throw Error('Invalid CAD coordinates.');
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return { info, geometry };
}

export function datum(part, info) {
  if (part.origin) return part.origin;
  const bore = info.bores.find(
    (b) =>
      b.a[1] <= info.min[1] + 1.2 && Math.abs(b.a[1] - b.b[1]) > 3 && threads[part.base].bores.includes(b.d),
  );
  if (!bore) throw Error('Could not locate the mounting face.');
  return [bore.a[0], info.min[1], bore.a[2]];
}

// Diameter alone cannot establish a thread. Offer only possible taps near the outer faces.
export function faceBores(info) {
  const options = [];
  for (const [index, b] of info.bores.entries()) {
    const axis = b.a.findIndex((v, i) => Math.abs(v - b.b[i]) > 0.001);
    if (axis < 0 || b.a.some((v, i) => i !== axis && Math.abs(v - b.b[i]) > 0.001)) continue;
    for (const [type, { bores: diameters, length }] of Object.entries(threads)) {
      if (info.thread === 'Metric' && !type.startsWith('M')) continue;
      if (info.thread === 'Imperial' && type.startsWith('M')) continue;
      const engagement = length / 2;
      if (!diameters.some((d) => Math.abs(d - b.d) < 0.04) || b.b[axis] - b.a[axis] < engagement - 0.05)
        continue;
      for (const side of [-1, 1]) {
        const point = [...(side < 0 ? b.a : b.b)];
        const face = (side < 0 ? info.min : info.max)[axis];
        if (Math.abs(point[axis] - face) > 1.2) continue;
        point[axis] = face;
        options.push({ index, point, axis, side, type, diameter: b.d });
      }
    }
  }
  return options;
}

export function customPart(info, entry, exit) {
  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3().setComponent(entry.axis, -entry.side);
  const rotation = new THREE.Quaternion().setFromUnitVectors(normal, up);
  const local = (v) =>
    new THREE.Vector3(...v).sub(new THREE.Vector3(...entry.point)).applyQuaternion(rotation);
  const lo = local(info.min),
    hi = local(info.max);
  const sockets = [];
  if (exit) {
    if (exit.axis !== entry.axis || exit.side === entry.side || exit.index === entry.index)
      throw Error('Choose a separate tap on the opposite face.');
    const { x, y, z } = local(exit.point);
    sockets.push({ x, y, z, type: exit.type, label: 'Confirmed tap' });
  }
  return {
    kind: 'custom',
    name: info.title || info.code,
    origin: entry.point,
    rotation,
    base: entry.type,
    sockets,
    bounds: [
      Math.max(Math.abs(lo.x), Math.abs(hi.x)),
      Math.max(Math.abs(lo.z), Math.abs(hi.z)),
      Math.max(lo.y, hi.y),
      0,
    ],
  };
}
