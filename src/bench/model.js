import * as THREE from 'three';
import { softboxes } from '../design/hardware.js';
import { customPart } from '../mechanics/cad.js';
import { stack, deckCode, deckOrigin, pitch } from './mounts.js';

export const scale = 0.004;
export const tableHeight = 1.006;

const cursorRing = new THREE.RingGeometry(15, 17, 64);
const rad = THREE.MathUtils.degToRad;
const metal = (color, metalness = 0.65) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness: 0.32 });
const paint = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false });
const selected = paint(0xffab5e);
const denied = paint(0xff392a);
const connected = paint(0x51ffca);
const cadSteel = metal(0xa7b3be);
const cadBlack = metal(0x39414a, 0.52);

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
  const { items, top } = stack(part.cad);
  for (const item of items) {
    const model = models.get(item.code);
    if (!model) continue;
    const { geometry, info } = model;
    const kind = item.part?.kind;
    const mesh = new THREE.Mesh(
      geometry,
      model.material ?? (['board', 'post', 'riser'].includes(kind) ? cadSteel : cadBlack),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    if (!item.part && part.cad.tap) {
      const { index, type, side } = part.cad.tap;
      const bore = model.taps.find((b) => b.index === index && b.side === side && b.type === type);
      if (!bore) continue;
      const mount = customPart(info, bore);
      mesh.quaternion.copy(mount.rotation);
      mesh.position.fromArray(mount.origin).negate().applyQuaternion(mesh.quaternion);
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
      else if (kind === 'mount') mesh.rotation.y = item.code === 'KS1' ? -Math.PI / 2 : Math.PI / 2;
      if (item === top && part.cad.yaw)
        mesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), rad(part.cad.yaw));
      mesh.position.applyQuaternion(mesh.quaternion);
    }
    mesh.position.x += item.x;
    mesh.position.y += item.y;
    mesh.position.z += item.z;
    group.add(mesh);
  }
  return group;
}

function mountingGrid() {
  const holes = [];
  for (let i = 0; i < 48; i++)
    for (let j = 0; j < 24; j++) holes.push((i - 23) * pitch, 0, (j - 12) * pitch);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(holes, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0x617182, size: 2, sizeAttenuation: false }),
  );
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
  const deck = new THREE.Group();
  const grid = mountingGrid();
  deck.add(grid);
  let panel;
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
  marker.renderOrder = 5;
  const guides = new THREE.Group();
  group.add(rays, marker, guides);
  const guideRing = new THREE.RingGeometry(2.5, 4, 24);
  function showTargets(targets) {
    guides.clear();
    for (const { seat } of targets) {
      const ring = new THREE.Mesh(guideRing, connected);
      ring.renderOrder = 4;
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(seat.x, seat.height, -seat.y);
      guides.add(ring);
    }
  }
  const mounted = new Map();

  function update(layout, segments) {
    const model = models.get(deckCode);
    if (panel?.geometry !== model?.geometry) {
      panel?.removeFromParent();
      panel = null;
      grid.visible = !model;
      if (model) {
        panel = new THREE.Mesh(model.geometry, model.material ?? cadSteel);
        panel.position.fromArray(deckOrigin).negate();
        panel.receiveShadow = true;
        deck.add(panel);
      }
    }
    for (const [id, mesh] of mounted) {
      const p = layout.find((p) => p.id === id);
      if (!p || mesh.userData.shape !== shapeKey(p)) {
        group.remove(mesh);
        mounted.delete(id);
      }
    }
    for (const p of layout) {
      if (!mounted.has(p.id)) {
        const mesh = imported(p, models);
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
      const y = seg.height;
      positions.push(seg.x1, y, -seg.y1, seg.x2, y, -seg.y2);
      const intensity = Math.min(1, 0.85 * Math.pow(seg.brightness, 0.28));
      for (let i = 0; i < 2; i++) colors.push(1, 0.012, 0.006, intensity);
    }
    rays.geometry.dispose();
    rays.geometry = new THREE.BufferGeometry();
    rays.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    rays.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    group.updateMatrixWorld();
  }

  function shapeKey({ cad }) {
    return JSON.stringify([cad, cad.codes.map((code) => models.get(code)?.geometry.id)]);
  }
  function highlight(p, valid = true, seat = null) {
    marker.visible = !!p;
    if (p) marker.position.set(seat?.x ?? p.x, seat?.height ?? 1, -(seat?.y ?? p.y));
    marker.material = !valid ? denied : seat ? connected : selected;
    marker.scale.setScalar(seat ? 0.63 : 1);
  }
  function pick(ray, exclude) {
    const targets = [...mounted.values()].filter((m) => m.userData.part !== exclude);
    return ray.intersectObjects(targets)[0]?.object.parent.userData.part;
  }
  function bounds(id) {
    return new THREE.Box3().setFromObject(mounted.get(id));
  }
  return { update, highlight, pick, group, edit, scene, bounds, showTargets };
}
