import * as THREE from 'three';
import { breadboard, softboxes } from '../design/hardware.js';
import { customPart } from '../mechanics/cad.js';
import { beamHeight as height, stack } from './mounts.js';

export const scale = 0.004;
export const tableHeight = 1.006;

const cube = new THREE.BoxGeometry();
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 40);
const torus = new THREE.TorusGeometry(32.5, 2.5, 10, 48);
const cursorRing = new THREE.RingGeometry(38, 40, 64);
const sheet = new THREE.PlaneGeometry();
const arrow = new THREE.ConeGeometry(8, 13, 3);
const rad = THREE.MathUtils.degToRad;
const metal = (color, metalness = 0.65) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness: 0.32 });
const paint = (color) => new THREE.MeshBasicMaterial({ color });
const alloy = metal(0xa7b3be);
const gold = metal(0xe8ae67);
const dark = metal(0x262c35, 0.36);
const black = metal(0x0c1014, 0.1);
black.side = THREE.DoubleSide;
const red = metal(0x762923, 0.5);
const light = paint(0xff402c);
const cyan = paint(0x7cf3e7);
const ivory = paint(0xffdda0);
const selected = paint(0xffab5e);
const denied = paint(0xff392a);
const coatings = {
  lens: [0x76dffe, 0.34],
  splitter: [0xffc783, 0.54],
  phase: [0x66e0da, 0.58],
  pbs: [0xbc9dff, 0.58],
  polarizer: [0x263955, 0.83],
  quarter: [0xbba4ff, 0.4],
  half: [0x75edc8, 0.38],
};
const glass = Object.fromEntries(
  Object.entries(coatings).map(([name, [color, opacity]]) => [
    name,
    new THREE.MeshPhysicalMaterial({
      color,
      opacity,
      metalness: 0.23,
      roughness: 0.09,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      clearcoat: 1,
    }),
  ]),
);

function shade() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(48, 48, 14, 48, 48, 48);
  grad.addColorStop(0, '#000c');
  grad.addColorStop(1, '#0000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 96, 96);
  return new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
  });
}
const shadow = shade();

const missing = new THREE.MeshBasicMaterial({ color: 0xff9a68, wireframe: true });
const cadBlack = metal(0x39414a, 0.52);
const cadSteel = alloy.clone();
cadBlack.side = cadSteel.side = THREE.DoubleSide;
cadBlack.flatShading = cadSteel.flatShading = true;
const upAxes = [
  [0, 1, 0],
  [0, -1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];

function imported(part, models) {
  const group = new THREE.Group();
  group.userData.part = part.id;
  const { items, top, center, opening } = stack(part.cad);
  const offset = top.part?.faceOffset ?? 0;
  for (const item of items) {
    const model = models.get(item.code);
    if (!model) {
      const placeholder = new THREE.Mesh(cube, missing);
      placeholder.scale.set(22, 24, 22);
      placeholder.position.y = item.y + 12;
      group.add(placeholder);
      continue;
    }
    const { geometry, info } = model;
    const kind = item.part?.kind;
    const mesh = new THREE.Mesh(
      geometry,
      model.material ?? (kind === 'board' || kind === 'post' ? cadSteel : cadBlack),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    if (!item.part && part.cad.tap) {
      const { index, type, side } = part.cad.tap;
      const bore = model.taps.find((b) => b.index === index && b.side === side && b.type === type);
      if (!bore) continue;
      const mount = customPart(info, bore);
      mesh.quaternion.copy(mount.rotation);
      mesh.position.fromArray(mount.origin).negate().applyQuaternion(mesh.quaternion);
      mesh.position.y += item.y;
    } else if (!item.part || kind === 'board' || part.cad.face !== undefined) {
      const up = new THREE.Vector3(...upAxes[part.cad.face ?? 0]);
      mesh.quaternion.setFromUnitVectors(up, new THREE.Vector3(0, 1, 0));
      const bounds = new THREE.Box3(new THREE.Vector3(...info.min), new THREE.Vector3(...info.max));
      bounds.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(mesh.quaternion));
      bounds.getCenter(mesh.position).negate();
      mesh.position.y = -bounds.min.y;
    } else {
      mesh.position.fromArray(model.origin).negate();
      if (item.code === 'KM100') mesh.rotation.z = Math.PI / 2;
      else if (kind === 'mount') mesh.rotation.y = Math.PI / 2;
      mesh.position.applyQuaternion(mesh.quaternion);
      mesh.position.x += item.x - top.x - offset;
      mesh.position.y += item.y;
      mesh.position.z += item.z - top.z;
    }
    group.add(mesh);
  }
  if (part.type !== 'hardware') {
    const mirror = part.type === 'mirror';
    const disc = new THREE.Mesh(cylinder, mirror ? alloy : glass[part.type]);
    const depth = top.code === 'KM100' ? 7 : 2.5;
    disc.scale.set(opening / 2, depth, opening / 2);
    disc.rotation.z = Math.PI / 2;
    disc.position.set(top.code === 'KM100' ? -depth / 2 : 0, center, 0);
    group.add(disc);
    const direction = new THREE.Mesh(arrow, ivory);
    direction.scale.set(0.55, 0.65, 0.25);
    direction.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    direction.position.set(24, 1, 0);
    group.add(direction);
  }
  return group;
}

function component(part, models) {
  if (part.cad) return imported(part, models);

  const group = new THREE.Group();
  group.userData.part = part.id;
  function add(geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = !material.transparent;
    group.add(mesh);
    return mesh;
  }
  const box = (mat, x, y, z, w, h, d) => add(cube, mat, x, y, z, w, h, d);
  const disc = (mat, x, r, t) => {
    const mesh = add(cylinder, mat, x, height, 0, r, t, r);
    mesh.rotation.z = Math.PI / 2;
    return mesh;
  };
  const post = (mat, y, r, h) => add(cylinder, mat, 0, y, 0, r, h, r);
  const { type } = part;
  add(sheet, shadow, 0, 0.1, 0, 118, 118, 1).rotation.x = -Math.PI / 2;
  post(black, 3, 34, 6);
  post(dark, 7, 31, 3);
  post(alloy, 9, 27, 1);
  post(dark, 11, 26, 3);
  post(alloy, 28, 8, 33);
  post(black, 22, 13, 19);
  post(alloy, 33, 12, 3);
  add(cylinder, dark, 0, 25, 15, 5, 10, 5).rotation.x = Math.PI / 2;
  add(cylinder, black, 0, 25, 21, 6, 3, 6).rotation.x = Math.PI / 2;
  for (const z of [-22, 22]) add(cylinder, alloy, 0, 13, z, 2.4, 1.5, 2.4);
  add(arrow, ivory, 25, 14, 0, 1, 1, 0.25).rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  if (type === 'laser') {
    box(dark, -5, height, 0, 52, 46, 52);
    box(red, -7, height, 0, 53, 8, 53);
    for (let x = -26; x < 18; x += 6) box(black, x, height + 24, 0, 3, 2, 43);
    disc(black, 22, 32, 8);
    disc(gold, 27, 31, 3);
    disc(part.power ? light : black, 29, Math.max(4, part.width / 2), 2);
    post(alloy, 47, 10, 14);
  } else if (type === 'splitter' || type === 'pbs') {
    box(dark, 0, 41, 0, 46, 9, 46).rotation.y = Math.PI / 4;
    box(glass.lens, 0, height, 0, 43, 60, 43).rotation.y = Math.PI / 4;
    box(glass[type], 0, height, 0, 1.5, 60, 60);
    box(type === 'pbs' ? cyan : ivory, 0, height + 30, 0, 2, 1, 60);
  } else if (type === 'detector' || type === 'stop') {
    box(dark, 0, height, 0, 14, 70, 70);
    for (const sign of type === 'detector' ? [1] : [-1, 1]) {
      disc(type === 'stop' ? black : alloy, 7 * sign, 33, 1);
      disc(black, 8 * sign, 30, 1);
      if (type === 'detector') {
        box(cyan, 9 * sign, height, 0, 0.8, 1, 58);
        box(cyan, 9 * sign, height, 0, 0.8, 58, 1);
      }
    }
    if (type === 'detector') box(cyan, 0, height + 35, 0, 11, 1.2, 48);
  } else {
    const ring = (mat, x) => {
      const mesh = add(torus, mat, x, height, 0, 1, 1, 1);
      mesh.rotation.y = Math.PI / 2;
    };
    ring(dark, 0);
    const trim = type === 'mirror' ? alloy : type === 'lens' ? gold : dark;
    for (const s of [-1, 1]) ring(trim, 5 * s);
    if (type === 'mirror') {
      disc(alloy, 2, 30, 3);
      disc(black, -2, 30, 5);
    } else if (type === 'iris') {
      const aperture = new THREE.RingGeometry(part.opening / 2, 31, 48);
      const diaphragm = add(aperture, black, 0, height, 0, 1, 1, 1);
      diaphragm.rotation.y = Math.PI / 2;
      diaphragm.userData.unique = true;
    } else if (type === 'lens') {
      const sag = 300 / Math.abs(part.focal);
      const profile = [];
      for (const side of [1, -1]) {
        for (let i = 0; i <= 12; i++) {
          const t = side === 1 ? i / 12 : 1 - i / 12;
          profile.push(
            new THREE.Vector2(30 * t, side * (1.4 + sag * (part.focal > 0 ? 1 - t * t : t * t))),
          );
        }
      }
      const lens = add(new THREE.LatheGeometry(profile, 48), glass.lens, 0, height, 0, 1, 1, 1);
      lens.userData.unique = true;
      lens.rotation.z = Math.PI / 2;
    } else {
      disc(glass[type], 0, 30, 2.2);
    }
    if ('axis' in part) {
      for (const x of [-3, 3]) box(ivory, x, height, 0, 1, 1.4, 59).rotation.x = rad(part.axis);
    }
    post(alloy, height + 37, 4, 7);
    post(type === 'phase' ? cyan : gold, height + 41, 5, 3);
  }
  return group;
}

function rayMesh() {
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.LineBasicMaterial({
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.LineSegments(geometry, material);
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return mesh;
}

export function createBoard(room, models) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f15);
  const deck = breadboard(43, 21);
  deck.scale.setScalar(scale);
  deck.position.y = tableHeight;
  const key = new THREE.DirectionalLight(0xfff5ec, 2.5);
  key.position.set(-2, 6, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 14 });
  key.shadow.normalBias = 0.001;
  scene.add(deck, key, new THREE.HemisphereLight(0xe4efff, 0x5c6377, 1.4));
  function edit(open) {
    if (open && !scene.environment) scene.environment = softboxes();
    (open ? scene : room).add(group);
  }

  const group = new THREE.Group();
  group.scale.setScalar(scale);
  group.position.y = tableHeight;
  room.add(group);
  const rays = rayMesh();
  rays.renderOrder = 2;
  const marker = new THREE.Mesh(cursorRing, selected);
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  group.add(rays, marker);
  const mounted = new Map();

  function update(layout, segments) {
    for (const [id, mesh] of mounted) {
      const p = layout.find((p) => p.id === id);
      if (!p || mesh.userData.shape !== shapeKey(p)) {
        mesh.children.forEach((child) => {
          if (child.userData.unique) child.geometry.dispose();
        });
        group.remove(mesh);
        mounted.delete(id);
      }
    }
    for (const p of layout) {
      if (!mounted.has(p.id)) {
        const mesh = component(p, models);
        mesh.userData.shape = shapeKey(p);
        group.add(mesh);
        mounted.set(p.id, mesh);
      }
      const mesh = mounted.get(p.id);
      mesh.position.set(p.x, 0, -p.y);
      mesh.rotation.y = rad(p.angle);
    }
    const positions = [],
      colors = [];
    for (const seg of segments) {
      positions.push(seg.x1, height, -seg.y1, seg.x2, height, -seg.y2);
      const intensity = Math.min(1, 0.85 * Math.pow(seg.brightness, 0.28));
      for (let i = 0; i < 2; i++) colors.push(1, 0.012, 0.006, intensity);
    }
    rays.geometry.dispose();
    rays.geometry = new THREE.BufferGeometry();
    rays.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    rays.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    group.updateMatrixWorld();
  }

  function shapeKey({ type, axis, width, opening, focal, power, cad }) {
    if (cad)
      return JSON.stringify([type, cad, cad.codes.map((code) => models.get(code)?.geometry.id)]);
    return [type, axis, width, opening, focal, !!power].join(':');
  }
  function highlight(p, valid = true) {
    marker.visible = !!p;
    if (p) marker.position.set(p.x, 1, -p.y);
    marker.material = valid ? selected : denied;
  }
  function pick(ray) {
    return ray.intersectObjects([...mounted.values()]).find((hit) => hit.object.material !== shadow)
      ?.object.parent.userData.part;
  }
  function bounds(id) {
    return new THREE.Box3().setFromObject(mounted.get(id));
  }
  return { update, highlight, pick, group, edit, scene, bounds };
}
