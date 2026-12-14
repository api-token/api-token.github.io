import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { modules } from './stages.js';
import { carrierWidth, pitch } from './mounts.js';

const material = (color, metalness = 0.64, roughness = 0.33) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });
const black = material(0x242a31, 0.6, 0.3);
const dark = material(0x0c1014, 0.35, 0.43);
const aluminum = material(0x454c55, 0.76, 0.31);
const steel = material(0xb9bfca, 0.89, 0.2);
const satin = material(0x778390, 0.79, 0.34);
const brass = material(0xd5a355, 0.78, 0.26);
const socket = new THREE.MeshBasicMaterial({ color: 0x06070a });
const indexMark = new THREE.MeshBasicMaterial({ color: 0xff613d });
const ringEdge = material(0x646e78, 0.86, 0.21);
const jacket = material(0x17181a, 0.2, 0.5);
const upright = new THREE.Vector3(0, 1, 0);
const along = new THREE.Vector3(1, 0, 0);
const across = new THREE.Vector3(0, 0, 1);
const cube = new THREE.BoxGeometry();
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 48);
const hex = new THREE.CylinderGeometry(1, 1, 1, 6);

function part(parent, geom, mat, x, y, z) {
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function box(parent, mat, x, y, z, w, h, d, bevel = 0) {
  const mesh = part(parent, bevel ? new RoundedBoxGeometry(w, h, d, 2, bevel) : cube, mat, x, y, z);
  if (!bevel) mesh.scale.set(w, h, d);
  return mesh;
}
function round(parent, mat, x, y, z, r, h, axis = upright, geom = cylinder) {
  const mesh = part(parent, geom, mat, x, y, z);
  mesh.scale.set(r, h, r);
  mesh.quaternion.setFromUnitVectors(upright, axis);
  return mesh;
}
function turned(parent, mat, x, y, z, profile, axis = upright) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, t]) => new THREE.Vector2(r, t)),
    64,
  );
  const mesh = part(parent, geometry, mat, x, y, z);
  mesh.quaternion.setFromUnitVectors(upright, axis);
  return mesh;
}
function bolt(parent, x, y, z, r, axis = upright) {
  const head = round(parent, satin, x, y, z, r, 0.65, axis);
  head.position.addScaledVector(axis, 0.3);
  const recess = round(parent, socket, x, y, z, r * 0.54, 0.1, axis, hex);
  recess.position.addScaledVector(axis, 0.65);
}
function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}
export function softboxes() {
  const width = 512,
    height = 256;
  const data = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width,
        v = y / height;
      const wall = v > 0.18 && v < 0.78;
      const white =
        wall && ((u > 0.05 && u < 0.14) || (u > 0.61 && u < 0.645) || (u > 0.76 && u < 0.79));
      const blue = wall && ((u > 0.33 && u < 0.39) || (u > 0.85 && u < 0.92));
      const light = white ? 2.7 : blue ? 1.5 : v > 0.78 && v < 0.84 ? 1.8 : 0.055;
      data.set(
        [light * (blue ? 0.48 : 1), light * (blue ? 0.7 : 1), light * (blue ? 1.25 : 1.02), 1],
        4 * (y * width + x),
      );
    }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}

function boardFinish() {
  const c = surface(512, 512),
    ctx = c.getContext('2d');
  const data = ctx.createImageData(512, 512);
  let seed = 42;
  function noise() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  }
  for (let row = 0; row < 512; row++) {
    const stripe = noise() * 10;
    for (let col = 0; col < 512; col++) {
      const v = 195 + stripe + noise() * 21;
      data.data.set([v, v, v, 255], 4 * (row * 512 + col));
    }
  }
  ctx.putImageData(data, 0, 0);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1 / pitch, 1 / pitch);
  const finish = material(0x687481, 0.61, 0.52);
  finish.map = texture;
  return finish;
}

const plate = boardFinish();
function tile() {
  const shape = new THREE.Shape();
  const s = pitch / 2;
  shape.moveTo(-s, -s);
  shape.lineTo(s, -s);
  shape.lineTo(s, s);
  shape.lineTo(-s, s);
  shape.closePath();
  const bore = new THREE.Path();
  bore.absarc(0, 0, 3.25, 0, Math.PI * 2, true);
  shape.holes.push(bore);
  const top = new THREE.ShapeGeometry(shape, 16);
  top.rotateX(-Math.PI / 2);
  return top;
}
const plateTile = tile();
const thread = new THREE.LatheGeometry(
  [
    [2.63, -6],
    [2.63, -3],
    [2.85, -2.8],
    [2.63, -2.5],
    [2.63, -2],
    [2.85, -1.8],
    [2.63, -1.5],
    [2.63, -0.65],
    [3.25, 0],
  ]
    .reverse()
    .map(([r, y]) => new THREE.Vector2(r, y)),
  32,
);
function board(plan) {
  const { left, right, height } = plan;
  const base = new THREE.Group();
  base.position.y = -height;
  base.add(breadboard((right - left) / pitch + 6, 9, (left + right + pitch) / 2));
  return base;
}

export function breadboard(columns, rows, center = 0) {
  const base = new THREE.Group();
  const w = columns * pitch,
    depth = rows * pitch;
  box(base, dark, center, -10.5, 0, w, 9, depth, 0.8);
  const top = new THREE.InstancedMesh(plateTile, plate, columns * rows);
  const taps = new THREE.InstancedMesh(thread, aluminum, columns * rows);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      matrix.makeTranslation(center + (i - (columns - 1) / 2) * pitch, 0, (j - (rows - 1) / 2) * pitch);
      top.setMatrixAt(i * rows + j, matrix);
      taps.setMatrixAt(i * rows + j, matrix);
    }
  }
  top.receiveShadow = taps.receiveShadow = true;
  base.add(top, taps);
  for (const sign of [-1, 1]) {
    box(base, aluminum, center, -7.45, (sign * depth) / 2, w, 14.9, 1, 0.4);
    box(base, aluminum, center + (sign * w) / 2, -7.45, 0, 1, 14.9, depth, 0.4);
  }
  return base;
}

function scaleTexture(length) {
  const c = surface(Math.min(4096, length * 12), 64),
    ctx = c.getContext('2d');
  ctx.scale(c.width / length, 1);
  ctx.strokeStyle = '#c2c8ca';
  ctx.fillStyle = '#d8dadd';
  ctx.textAlign = 'center';
  ctx.font = '22px monospace';
  for (let i = 0; i < length; i++) {
    ctx.lineWidth = i % 5 ? 0.085 : 0.15;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, i % 10 === 0 ? 30 : i % 5 === 0 ? 22 : 12);
    ctx.stroke();
    if (i % 10 === 0 && i !== 0) {
      ctx.save();
      ctx.translate(i, 55);
      ctx.scale(0.092, 1);
      ctx.fillText(i, 0, 0);
      ctx.restore();
    }
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function rail(plan) {
  const rail = new THREE.Group();
  const { left, right, height } = plan;
  const length = right - left + 25;
  rail.position.set((left + right) / 2, -height, 0);
  box(rail, black, 0, 2.65, 0, length, 5.3, 19, 0.45);
  box(rail, dark, 0, 6, 0, length, 2, 13);
  box(rail, aluminum, 0, 8, 0, length, 2.8, 18.8, 0.4);
  box(rail, black, 0, 9.4, 0, length - 0.15, 0.5, 17);
  const marks = part(
    rail,
    new THREE.PlaneGeometry(length, 4.6),
    new THREE.MeshBasicMaterial({
      map: scaleTexture(length),
      transparent: true,
      depthWrite: false,
    }),
    0,
    2.75,
    9.52,
  );
  marks.castShadow = false;
  for (const x of [left, right]) {
    round(rail, dark, x - rail.position.x, 9.65, 0, 5.5, 0.4);
    bolt(rail, x - rail.position.x, 9.84, 0, 4.45);
  }
  return rail;
}

const grip = new THREE.CylinderGeometry(1, 1, 1, 80);
const vertices = grip.attributes.position;
for (let i = 0; i < vertices.count; i++) {
  const x = vertices.getX(i),
    z = vertices.getZ(i);
  const k = Math.round((Math.atan2(x, z) * 40) / Math.PI) % 2 ? 0.935 : 1;
  vertices.setXYZ(i, k * x, vertices.getY(i), k * z);
}
grip.computeVertexNormals();

function knob(parent, x, y, z, r) {
  round(parent, satin, x, y, z + 1.4, r * 0.48, 3, across);
  round(parent, black, x, y, z + 4.8, r, 5.2, across, grip);
  round(parent, aluminum, x, y, z + 7.45, r * 0.9, 0.36, across);
  round(parent, dark, x, y, z + 7.68, r * 0.74, 0.17, across);
  round(parent, socket, x, y, z + 7.8, r * 0.39, 0.15, across, hex);
}

function support(group, height) {
  const post = new THREE.Group();
  post.position.set(group.x, -height, 0);
  const h = height - group.drop;
  const w = carrierWidth;
  box(post, black, 0, 12, 0, w, 4.5, 25, 0.55);
  for (const sign of [-1, 1]) box(post, black, 0, 8.3, sign * 11.1, w, 5, 2.8, 0.4);
  knob(post, 0, 10.4, 12.5, 3.1);
  for (const x of [-7, 7]) bolt(post, x, 14.2, -9, 1.75);
  round(post, satin, 0, 14.6, 0, 9.9, 0.75);
  turned(post, black, 0, 15, 0, [
    [0, 0],
    [9.5, 0],
    [9.5, 2],
    [9, 2.4],
    [9, 14.6],
    [8.5, 15.2],
    [6, 15.2],
    [6, 0],
  ]);
  round(post, aluminum, 0, 28, 0, 9.05, 0.55);
  round(post, steel, 0, (h + 29) / 2, 0, 6.35, h - 29);
  if (h > 50) {
    round(post, black, 0, (h + 9) / 2, 0, 8.9, h - 49);
    round(post, satin, 0, h - 20, 0, 9, 0.68);
    round(post, dark, 0, h - 19, 0, 7.6, 1.6);
  }
  round(post, dark, 0, 30.2, 0, 6.65, 0.35);
  knob(post, 0, 23.8, 8.4, 4.25);
  round(post, black, 0, h - 1.55, 0, 7.6, 3.1);
  round(post, brass, 0, h - 0.45, 0, 7.64, 0.5);
  const length = group.parts.at(-1).x - group.parts[0].x;
  box(post, black, 0, h + 1, 0, length + 12, 3, 13, 0.65);
  return post;
}

function ring(parent, x, r, depth, selected) {
  const d = depth / 2;
  const outer = r + 3;
  turned(
    parent,
    black,
    x,
    0,
    0,
    [
      [r, -d],
      [outer - 0.4, -d],
      [outer, -d + 0.35],
      [outer, d - 0.35],
      [outer - 0.4, d],
      [r, d],
      [r, -d],
    ],
    along,
  );
  for (const side of [-1, 1]) {
    const at = x + side * d;
    turned(
      parent,
      ringEdge,
      at,
      0,
      0,
      [
        [r - 0.03, -0.13],
        [r + 0.97, -0.13],
        [r + 0.97, 0.13],
        [r - 0.03, 0.13],
        [r - 0.03, -0.13],
      ],
      along,
    );
    for (const y of [-r - 0.5, r + 0.5]) box(parent, socket, at, y, 0, 0.32, 1.1, 0.8);
  }
  const band = selected ? indexMark : ringEdge;
  turned(
    parent,
    band,
    x,
    0,
    0,
    [
      [outer + 0.015, -d * 0.64],
      [outer + 0.015, -d * 0.64 + 0.32],
    ],
    along,
  );
  box(parent, black, x, -outer - 0.35, 0, Math.min(9, depth), 3.2, 12, 0.45);
  bolt(parent, x, outer - 0.08, 0, Math.min(1.9, depth * 0.35));
}

function label(parent, x, y, z, w, h, paint) {
  const c = surface(512, 192);
  paint(c.getContext('2d'));
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const decal = part(
    parent,
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
    }),
    x,
    y,
    z,
  );
  decal.castShadow = false;
}
function source(parent, x, radius, color) {
  const r = Math.max(14, radius + 3.5);
  const casing = material(0x343d47, 0.73, 0.29);
  box(parent, casing, x - 3, 0, 0, 44, 23, 31, 1.2);
  box(parent, satin, x - 3, -11.9, 0, 47, 1.4, 37, 0.35);
  box(parent, black, x - 3, -13.3, 0, 47, 1.6, 37, 0.35);
  box(parent, black, x, -(r + 14) / 2, 0, 21, r - 14 + 3, 19, 0.55);
  for (const end of [-1, 1]) {
    const plateX = x - 3 + end * 22;
    box(parent, black, plateX, 0, 0, 1.6, 22.8, 30.9, 0.65);
    for (const sign of [-1, 1]) {
      bolt(parent, x - 3 + end * 20, -11.25, sign * 16.7, 1.42);
      for (const row of [-1, 1])
        bolt(parent, plateX + end * 0.8, sign * 9.1, row * 13, 1.2, along.clone().multiplyScalar(end));
    }
  }
  for (let j = -5; j <= 5; j++) box(parent, black, x - 3, 12.15, j * 2.55, 42, 2.1, 1.4, 0.23);
  for (let j = -1; j <= 1; j++) box(parent, dark, x - 3, -7 + j * 1.35, 15.51, 41, 0.6, 0.2);
  label(parent, x - 4, 3, 15.55, 29, 10, (ctx) => {
    ctx.fillStyle = '#d2d5d5';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = '#12171b';
    ctx.font = 'bold 43px sans-serif';
    ctx.fillText('LD   /   04', 19, 53);
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText('COLLIMATED  OUTPUT', 20, 91);
    ctx.fillRect(18, 109, 470, 3);
    for (let i = 0; i < 72; i++) ctx.fillRect(19 + i * 4, 125, i % 4 ? 1.5 : 3, 44);
    ctx.font = '25px monospace';
    ctx.fillText('SN  0467', 343, 158);
    ctx.fillStyle = '#ffbf24';
    ctx.beginPath();
    ctx.moveTo(422, 8);
    ctx.lineTo(475, 99);
    ctx.lineTo(369, 99);
    ctx.fill();
    ctx.strokeStyle = '#161816';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      ctx.moveTo(410, 67);
      ctx.lineTo(410 + 16 * Math.cos((i * Math.PI) / 6), 67 + 16 * Math.sin((i * Math.PI) / 6));
    }
    ctx.moveTo(409, 67);
    ctx.lineTo(450, 67);
    ctx.stroke();
  });
  round(parent, steel, x - 26.5, 0, 0, 5, 2, along, hex);
  round(parent, brass, x - 28.5, 0, 0, 3.55, 2, along);
  round(parent, steel, x - 31.5, 0, 0, 4.25, 5, along, grip);
  round(parent, dark, x - 37, 0, 0, 3, 6, along);
  for (let i = 0; i < 5; i++) round(parent, jacket, x - 35 - i * 1.4, 0, 0, 3.15 - i * 0.15, 0.7, along);
  const lead = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x - 39, 0, 0),
    new THREE.Vector3(x - 58, -1, 1),
    new THREE.Vector3(x - 80, -11, 10),
    new THREE.Vector3(x - 103, -33, 19),
    new THREE.Vector3(x - 122, -70, 23),
    new THREE.Vector3(x - 164, -142, 19),
    new THREE.Vector3(x - 232, -376, 3),
    new THREE.Vector3(x - 260, -720, 0),
  ]);
  part(parent, new THREE.TubeGeometry(lead, 152, 1.8, 12), jacket, 0, 0, 0);
  round(parent, new THREE.MeshBasicMaterial({ color: 0x8aec7c }), x - 25.9, 6, 8, 0.8, 0.3, along);
  round(parent, brass, x + 21, 0, 0, 8, 3, along);
  round(parent, dark, x + 23, 0, 0, r - 0.6, 2.5, along);
  round(parent, black, x + 27.5, 0, 0, r, 7, along, grip);
  round(parent, ringEdge, x + 31.6, 0, 0, r - 0.15, 1.2, along);
  round(parent, black, x + 32.7, 0, 0, r - 0.45, 1.1, along);
  turned(
    parent,
    dark,
    x + 33,
    0,
    0,
    [
      [r - 0.55, 0],
      [r - 0.55, 1],
      [r - 2.4, 1],
      [r - 2.4, 0],
    ],
    along,
  );
  round(parent, material(0x16102d, 0.82, 0.17), x + 33.35, 0, 0, r - 2.3, 0.15, along);
  round(parent, new THREE.MeshBasicMaterial({ color }), x + 33.48, 0, 0, 0.6, 0.2, along);
}

export function orient(group, lens, pivot) {
  group.rotation.set(
    0,
    THREE.MathUtils.degToRad(-(lens.tilt ?? 0)),
    THREE.MathUtils.degToRad(lens.tip ?? 0),
    'ZYX',
  );
  group.position.set(pivot, lens.shiftY ?? 0, lens.shiftZ ?? 0);
  group.position.sub(new THREE.Vector3(pivot, 0, 0).applyQuaternion(group.quaternion));
}

function micrometer(parent, x, y, z, key, value, axis) {
  const drive = new THREE.Group();
  drive.userData.axis = key;
  drive.position.set(x, y, z);
  drive.quaternion.setFromUnitVectors(upright, axis);
  parent.add(drive);
  round(drive, brass, 0, 1, 0, 3, 2);
  round(drive, steel, 0, 4, 0, 1.7, 5);
  const at = 6.5 + value * 0.42;
  round(drive, satin, 0, at, 0, 3.15, 3);
  round(drive, steel, 0, at + 3.6, 0, 3.42, 4.4, upright, grip);
  round(drive, aluminum, 0, at + 5.86, 0, 3.16, 0.32);
  round(drive, socket, 0, at + 6.05, 0, 1, 0.1, upright, hex);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 + value * Math.PI;
    const tick = box(
      drive,
      dark,
      3.16 * Math.sin(a),
      at - 0.5,
      3.16 * Math.cos(a),
      0.12,
      i % 4 ? 0.94 : 1.9,
      0.1,
    );
    tick.rotation.y = a;
  }
}

function adapter(parent, x, y, z, w = 18, d = 22) {
  box(parent, black, x, y, z, w, 2.1, d, 0.38);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1])
      bolt(parent, x + side * (w / 2 - 2.4), y + 1, z + end * (d / 2 - 2.35), 1.32);
  }
}

function stageStack(parent, s, drop, selected) {
  const { x, r, stages, shiftY, shiftZ, tip, tilt } = s;
  const seat = stages.includes('shiftY') ? 0 : shiftY;
  let y = -r - s.rise - 4 + seat;
  const height = drop + y - 1.5;
  box(parent, black, x, y - height / 2, 0, Math.min(s.depth ?? 12, 12), height, 12, 0.4);
  adapter(parent, x, y - 1, 0, stages.length ? 19 : 13, stages.length ? 24 : 16);
  let z = stages.includes('shiftZ') ? 0 : shiftZ;
  for (const key of stages) {
    const unit = new THREE.Group();
    unit.userData.element = s.target;
    unit.userData.axis = key;
    parent.add(unit);
    unit.position.set(x, y, z);
    const travel = s.dials[key];
    const h = modules[key].height;
    const up = key === 'shiftY' ? shiftY : 0;
    const side = key === 'shiftZ' ? shiftZ : 0;
    const top = h + up;
    box(unit, black, 0, 1.2, 0, 20, 2.4, 25, 0.4);
    if (key === 'shiftZ') {
      for (const sign of [-1, 1]) {
        round(unit, steel, sign * 6, 3.55, 0, 1.1, 24, across);
        box(unit, aluminum, sign * 6, 4.9, side, 4, 2.5, 16, 0.32);
      }
      box(unit, dark, 0, 4, side, 6, 3.5, 19, 0.4);
      box(unit, black, 0, top - 1.2, side, 20, 2.4, 22, 0.3);
    } else if (key === 'shiftY') {
      for (const sign of [-1, 1]) {
        for (const end of [-1, 1]) {
          round(unit, steel, sign * 6, top / 2, end * 7, 1.5, top - 3);
          round(unit, aluminum, sign * 6, 3.25, end * 7, 2.25, 2);
        }
      }
      const jack = box(unit, aluminum, 0, top / 2, 0, 14, top - 4, 9, 0.6);
      jack.rotation.y = 0.15;
      box(unit, black, 0, top - 1.4, 0, 20, 2.8, 24, 0.36);
    } else if (key === 'tip') {
      const angle = THREE.MathUtils.degToRad(tip);
      const curve = new THREE.Shape();
      const R = -y - 2.5;
      curve.absarc(0, -y, R, -Math.PI / 2 - 9 / R, -Math.PI / 2 + 9 / R, false);
      curve.lineTo(9, top - 1);
      curve.lineTo(-9, top - 1);
      curve.closePath();
      const cradle = part(
        unit,
        new THREE.ExtrudeGeometry(curve, { depth: 20, bevelEnabled: false }),
        aluminum,
        0,
        0,
        -10,
      );
      cradle.rotation.z = angle;
      cradle.position.x = -y * Math.sin(angle);
      cradle.position.y = -y * (1 - Math.cos(angle));
      const rocker = box(unit, black, cradle.position.x, top - 1, 0, 19, 2, 23, 0.3);
      rocker.rotation.z = angle;
    } else {
      round(unit, aluminum, 0, 3.3, 0, 9.85, 2.2);
      round(unit, brass, 0, 4.4, 0, 9.5, 0.45);
      const dial = round(unit, black, 0, 5.7, 0, 9.7, 2.6);
      dial.rotation.y = -THREE.MathUtils.degToRad(tilt);
      for (let j = -6; j <= 6; j++) {
        const a = j * 0.17 + (tilt * Math.PI) / 180;
        const line = box(
          unit,
          satin,
          9.73 * Math.sin(a),
          5.8,
          9.73 * Math.cos(a),
          0.14,
          j % 3 ? 0.7 : 1.6,
          0.08,
        );
        line.rotation.y = a;
      }
    }
    const screwX = key === 'tip' || key === 'shiftZ' ? -5 : 5;
    const screwY = key === 'shiftY' ? 3.9 : 3.25;
    box(unit, black, screwX, screwY, 12.4, 8, 6, 4, 0.5);
    micrometer(unit, screwX, screwY, 14.4, key, travel, across);
    if (selected) box(unit, indexMark, -screwX * 1.35, 1.3, 12.53, 3, 0.5, 0.1);
    y += top;
    z += side;
  }
  const cap = new THREE.Group();
  parent.add(cap);
  orient(cap, s, s.pivot);
  box(cap, black, x, -r - 2.5, 0, Math.min(s.depth ?? 12, 12), 4, 12, 0.45);
  if (stages.length) adapter(cap, x, -r - 3, 0, 16, 18);
}

function target(parent, x, r) {
  for (const sign of [-1, 1]) {
    box(parent, black, x, sign * (r - 1), 0, 4, 2, 2 * r, 0.36);
    box(parent, black, x, 0, sign * (r - 1), 4, 2 * r, 2, 0.36);
    for (const side of [-1, 1]) bolt(parent, x + 2, sign * (r - 1), side * (r - 1), 0.68, along);
  }
  box(parent, black, x, -r - 0.4, 0, 6, 3, 10, 0.4);
}

function dispose(group) {
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && ![cube, cylinder, hex, grip, plateTile, thread].includes(o.geometry))
      o.geometry.dispose();
    if (
      o.material &&
      ![black, dark, aluminum, steel, satin, brass, socket, indexMark, ringEdge, jacket, plate].includes(
        o.material,
      )
    ) {
      o.material.map?.dispose();
      o.material.dispose();
    }
  });
  group.removeFromParent();
}

export function createHardware(scene) {
  scene.environment = softboxes();
  scene.environmentIntensity = 0.87;
  const key = new THREE.DirectionalLight(0xfff6eb, 2.35);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.normalBias = 0.09;
  key.shadow.bias = -0.00016;
  const fill = new THREE.DirectionalLight(0xcde3ff, 0.54);
  fill.position.set(1, 0.6, -0.7);
  const sky = new THREE.HemisphereLight(0xe2edff, 0x666476, 1.35);
  const root = new THREE.Group();
  scene.add(root, key, key.target, fill, sky);
  let fixed,
    baseKey,
    holders = [];
  function draw(plan, selected, color, visible) {
    root.visible = visible;
    if (!visible) return;
    const { height, left, right } = plan;
    const size = [height, left, right].join(':');
    if (size !== baseKey) {
      baseKey = size;
      if (fixed) dispose(fixed);
      fixed = new THREE.Group();
      fixed.add(board(plan), rail(plan));
      root.add(fixed);
      const center = (left + right) / 2,
        span = Math.max(145, (right - left) / 2 + 35);
      key.position.set(center - span * 0.65, span * 1.7, span * 0.5);
      key.target.position.set(center, -height / 2, 0);
      Object.assign(key.shadow.camera, {
        left: -span,
        right: span,
        top: span,
        bottom: -span,
        near: 1,
        far: span * 4,
      });
      key.shadow.camera.updateProjectionMatrix();
    }
    holders.slice(plan.groups.length).forEach(dispose);
    holders = plan.groups.map((station, j) => {
      const key = JSON.stringify([
        height,
        station,
        station.parts.some((s) => s.target === selected) ? selected : null,
        station.parts[0].kind === 'source' ? [color, plan.beamRadius] : null,
      ]);
      let mount = holders[j];
      if (mount?.userData.key === key) return mount;
      if (mount) dispose(mount);
      mount = new THREE.Group();
      mount.userData.key = key;
      const base = support(station, height);
      const first = station.parts[0];
      base.userData.element = first.target;
      base.userData.slide = first.kind === 'screen' ? 'screen' : first.i;
      mount.add(base);
      for (const s of station.parts) {
        const unit = new THREE.Group();
        unit.userData.element = s.target;
        const cell = new THREE.Group();
        unit.add(cell);
        orient(cell, s, s.pivot);
        if (s.kind === 'lens') ring(cell, s.x, s.r - 3, s.depth, s.i === selected);
        if (s.kind === 'source') source(cell, s.x, plan.beamRadius, color);
        if (s.kind === 'screen') {
          cell.userData.slide = 'screen';
          target(cell, s.x, s.r);
        }
        stageStack(unit, s, station.drop, s.target === selected);
        mount.add(unit);
      }
      root.add(mount);
      return mount;
    });
  }
  return {
    root,
    draw,
    get holders() {
      return holders;
    },
  };
}
