import * as THREE from 'three';
import { softboxes } from '../softboxes.js';
import { customPart } from '../mechanics/cad.js';
import { gridMaterial } from '../mechanics/gridMaterial.js';
import { matchesModel } from './mountingPoints.js';
import { aperturePose, stack, deckCode, deckOrigin, pitch, tapAt } from './mounts.js';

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
const focusMaterial = metal(0xffa568, 0.35);
focusMaterial.emissive.setHex(0x8a3614);
focusMaterial.side = THREE.DoubleSide;
focusMaterial.flatShading = true;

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

const barrel = new THREE.CylinderGeometry(1, 1, 1, 48).rotateZ(-Math.PI / 2);
const anodized = metal(0x252b34);
const red = metal(0xc32e21, 0.35);
const lit = new THREE.MeshBasicMaterial({ color: 0xff4129 });

// A simulated laser insert belongs to the aperture, independent of whether
// its surrounding mount is illustrated, loaded from STEP or still loading.
function addLaser(group, part, assembly) {
  const { top, opening } = assembly;
  const pose = aperturePose(part.cad, assembly);
  const radius = opening / 2;
  const body = Math.max(radius, Math.min(15, top.part.diameter / 2));
  const angle = rad(pose.angle);
  function section(front, back, r, material) {
    const mesh = new THREE.Mesh(barrel, material);
    mesh.scale.set(front - back, r, r);
    mesh.rotation.y = angle;
    const x = (front + back) / 2;
    mesh.position.set(pose.x + x * Math.cos(angle), pose.height, pose.z - x * Math.sin(angle));
    mesh.userData.index = top.index;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  // The output window ends exactly at the plane where rays originate.
  section(0, -0.5, Math.min(radius, part.width / 2), part.power > 0 ? lit : anodized);
  section(-0.5, -12, radius, cadBlack);
  section(-12, -16, body, cadSteel);
  section(-16, -64, body * 0.96, anodized);
  section(-19, -25, body, red);
  for (const x of [-47, -51, -55, -59]) section(x, x - 2, body, cadBlack);
  section(-64, -68, body, cadBlack);
  section(-68, -72, body * 0.48, cadSteel);
  section(-72, -73, body * 0.31, part.power > 0 ? lit : anodized);
}

function imported(part, models, skip = 0) {
  const group = new THREE.Group();
  group.userData.part = part.id;
  const assembly = stack(part.cad);
  const { items, top } = assembly;
  if (part.type === 'laser') addLaser(group, part, assembly);
  const skipped = new Set();
  for (const [i, item] of items.entries()) {
    if (i < skip) continue;
    const model = models.get(item.code);
    const tap = tapAt(part.cad, i);
    if (skipped.has(item.parentIndex) || (model && tap && !matchesModel(model, tap))) {
      skipped.add(i);
      continue;
    }
    if (!model) continue;
    const { geometry, info, stage } = model;
    const kind = item.part?.kind;
    const pieces = stage ? [stage.fixed, stage.carriage] : [geometry];
    for (const piece of pieces) {
      const mesh = new THREE.Mesh(
        piece,
        model.material ?? (['board', 'post', 'riser'].includes(kind) ? cadSteel : cadBlack),
      );
      // Both halves of a stage and every copy in a rod pack belong to one item.
      mesh.userData.index = i;
      mesh.castShadow = mesh.receiveShadow = true;
      if (tap) {
        const mount =
          item.part ??
          customPart(
            info,
            model.taps.find(
              (b) => b.index === tap.index && b.side === tap.side && b.type === tap.type,
            ),
          );
        mesh.quaternion.copy(mount.rotation);
        mesh.position.fromArray(mount.origin).negate().applyQuaternion(mesh.quaternion);
      } else if (!item.part || kind === 'board' || part.cad.face !== undefined) {
        const up = new THREE.Vector3(...upAxes[part.cad.face ?? 0]);
        mesh.quaternion.setFromUnitVectors(up, new THREE.Vector3(0, 1, 0));
        const bounds = new THREE.Box3(
          new THREE.Vector3(...info.min),
          new THREE.Vector3(...info.max),
        );
        bounds.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(mesh.quaternion));
        bounds.getCenter(mesh.position).negate();
        mesh.position.y = -bounds.min.y;
      } else {
        mesh.position.fromArray(model.origin).negate();
        if (item.part.rotationXYZ && !model.illustrated)
          mesh.rotation.set(...item.part.rotationXYZ.map(rad));
        else if (item.part.rotateX && !model.illustrated) mesh.rotation.x = rad(item.part.rotateX);
        else if (kind === 'mount') mesh.rotation.y = Math.PI / 2;
        if (item === top && part.cad.yaw)
          mesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), rad(part.cad.yaw));
        mesh.position.applyQuaternion(mesh.quaternion);
      }
      const up = new THREE.Vector3(0, 1, 0);
      if (piece === stage?.carriage && item.travel) {
        const { x = 0, y = 0, z = 0, yaw = 0 } = item.travel;
        mesh.rotateOnWorldAxis(up, rad(yaw));
        mesh.position.applyAxisAngle(up, rad(yaw)).add(new THREE.Vector3(x, y, z));
      }
      if (item.angle) {
        mesh.rotateOnWorldAxis(up, rad(item.angle));
        mesh.position.applyAxisAngle(up, rad(item.angle));
      }
      mesh.position.x += item.x;
      mesh.position.y += item.y;
      mesh.position.z += item.z;
      if (item.part?.pack && item.part.cage) {
        const { holes, y } = item.part.cage;
        for (const hole of holes) {
          const copy = mesh.clone();
          copy.position.add(
            new THREE.Vector3(0, hole.y - y, hole.z).applyAxisAngle(up, rad(item.angle)),
          );
          group.add(copy);
        }
      } else group.add(mesh);
    }
  }
  return group;
}

function mountingGrid() {
  const grid = new THREE.Mesh(
    new THREE.BoxGeometry(48 * pitch, 60, 24 * pitch),
    gridMaterial({ top: 30, pitch, radius: 2.5 }),
  );
  grid.position.set(pitch / 2, -30, -pitch / 2);
  grid.receiveShadow = true;
  return grid;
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
  const overlay = new THREE.Group();
  group.add(rays, marker, guides, overlay);
  const ghost = new THREE.MeshStandardMaterial({
    color: 0x6dffe0,
    roughness: 0.4,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
  });
  function previewJoint({ base, next }, moving) {
    const mesh = imported(next, models, base.cad.codes.length);
    mesh.position.set(next.x, 0, -next.y);
    mesh.rotation.y = rad(next.angle);
    for (const child of mesh.children) child.material = ghost;
    overlay.add(mesh);
    // The ghost has no optical effect until drop. Keep the emitting
    // assembly visible at the origin of the live rays in the meantime.
    if (mounted.has(moving) && next.type !== 'laser') mounted.get(moving).visible = false;
  }
  function showBolts(holes, valid) {
    marker.visible = false;
    for (const { x, y } of holes) {
      const ring = new THREE.Mesh(guideRing, valid ? connected : denied);
      ring.renderOrder = 5;
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.5, -y);
      overlay.add(ring);
    }
  }
  const guideRing = new THREE.RingGeometry(2.5, 4, 24);
  function showTargets(targets) {
    for (const mesh of guides.children) mesh.dispose();
    guides.clear();
    if (!targets.length) return;
    // Adjacent valid patterns often share the same holes.
    const seats = new Map();
    for (const target of targets) {
      for (const s of target.holes ?? [target.seat])
        seats.set([s.x, s.y, s.height].map(Math.round).join(','), s);
    }
    const rings = new THREE.InstancedMesh(guideRing, connected, seats.size);
    rings.renderOrder = 4;
    const matrix = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    let i = 0;
    for (const s of seats.values()) rings.setMatrixAt(i++, matrix.setPosition(s.x, s.height, -s.y));
    guides.add(rings);
  }
  const mounted = new Map();
  const highlighted = new Map();

  function focus(id, index) {
    // Finishes are shared between assemblies. Swap only the selected meshes.
    for (const [mesh, material] of highlighted) mesh.material = material;
    highlighted.clear();
    for (const mesh of mounted.get(id)?.children ?? []) {
      if (mesh.userData.index !== index) continue;
      highlighted.set(mesh, mesh.material);
      mesh.material = focusMaterial;
    }
  }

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

  function shapeKey({ cad, type, width, power }) {
    const laser = type === 'laser' && [width, power > 0];
    return JSON.stringify([cad, laser, cad.codes.map((code) => models.get(code)?.geometry.id)]);
  }
  function highlight(p, valid = true, seat = null) {
    overlay.clear();
    for (const mesh of mounted.values()) mesh.visible = true;
    marker.visible = !!p;
    if (p) marker.position.set(seat?.x ?? p.x, seat?.height ?? 1, -(seat?.y ?? p.y));
    marker.material = !valid ? denied : seat ? connected : selected;
    marker.scale.setScalar(seat ? 0.63 : 1);
  }
  function pick(ray, exclude) {
    const targets = [...mounted.values()].filter((m) => m.userData.part !== exclude);
    const mesh = ray.intersectObjects(targets)[0]?.object;
    if (mesh) return { id: mesh.parent.userData.part, index: mesh.userData.index };
  }
  function bounds(id, index) {
    const box = new THREE.Box3();
    for (const mesh of mounted.get(id).children) {
      if (mesh.userData.index === index) box.expandByObject(mesh);
    }
    return box;
  }
  return {
    update,
    highlight,
    focus,
    pick,
    group,
    edit,
    scene,
    bounds,
    showTargets,
    showBolts,
    previewJoint,
  };
}
