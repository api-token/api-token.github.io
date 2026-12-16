import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Line3, Matrix4, PerspectiveCamera, Raycaster, Scene, Texture, Triangle, Vector3 } from 'three';
import { firVariants, plantFirs } from '../src/firs.js';
import { installLandscape } from '../src/landscape.js';

function fixture() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(64, 1.6, 0.03, 150);
  const requests = [];
  const textures = {
    async loadAsync(url) {
      requests.push(url);
      return new Texture();
    },
  };
  let update;
  const ready = new Promise((resolve) => {
    update = installLandscape(scene, new Texture(), textures, resolve);
  });
  return { scene, camera, update, requests, ready };
}

test('only a view through the windows loads the exterior, once for both walls', async () => {
  const { scene, camera, update, requests, ready } = fixture();
  const [outside] = scene.children;
  camera.position.set(-1, 1.73, 2);
  camera.lookAt(-6, 1.73, 2);
  update(camera);
  assert.equal(outside.visible, false);
  assert.equal(requests.length, 0);

  camera.lookAt(1, 1.73, -6);
  update(camera);
  assert.equal(outside.visible, true);
  assert.ok(requests.length > 0);
  const count = requests.length;
  camera.lookAt(6, 1.73, -1);
  update(camera);
  assert.equal(outside.visible, true);
  assert.equal(requests.length, count);
  await ready;
});

test('house windows enable the exterior only while supplied and in view', async () => {
  const { scene, camera, update, requests, ready } = fixture();
  const [outside] = scene.children;
  const west = new Box3(new Vector3(-19.2, 1.42, 2.09), new Vector3(-19.2, 3.02, 5.11));
  const south = new Box3(new Vector3(-2.05, 0.43, 19.5), new Vector3(2.05, 4.15, 19.5));
  camera.position.set(-17, 1.73, 4);
  camera.lookAt(-19.2, 1.73, 4);
  update(camera, [south]);
  assert.equal(outside.visible, false);
  assert.equal(requests.length, 0);
  update(camera, [south, west]);
  assert.equal(outside.visible, true);
  assert.ok(requests.length > 0);
  await ready;
  const count = requests.length;
  camera.position.set(0, 1.73, 17);
  camera.lookAt(0, 1.73, 19.5);
  const advance = update(camera, [south, west]);
  assert.equal(outside.visible, true);
  assert.equal(advance(0.1), false); // Water has not rendered.
  update(camera);
  assert.equal(outside.visible, false);
  assert.equal(requests.length, count);
});

test('glazing spans the lab and house windows and leaves the porch open', async () => {
  const { scene, camera, update, ready } = fixture();
  const side = new Box3(new Vector3(-19.325, 0.31, 6.38), new Vector3(-19.075, 3.04, 6.685));
  const porch = new Box3(new Vector3(-21.2, 0, 6.1), new Vector3(-19.2, 3.54, 10.1));
  camera.position.set(-17, 1.73, 7.47);
  camera.lookAt(-21, 1.73, 7.47);
  update(camera, [side, porch]);
  await ready;
  scene.updateMatrixWorld();
  const panes = scene.getObjectsByProperty('name', 'Window glass');
  const ray = new Raycaster();
  function hits(x, z, dx, dz) {
    ray.set(new Vector3(x, 1.73, z), new Vector3(dx, 0, dz));
    return ray.intersectObjects(panes).map(hit => hit.distance);
  }
  assert.deepEqual(hits(1, 0, 0, -1).map(d => d.toFixed(2)), ['5.85']);
  assert.deepEqual(hits(0, -1, 1, 0).map(d => d.toFixed(2)), ['5.85']);
  assert.deepEqual(hits(-17, 6.5, -1, 0).map(d => d.toFixed(2)), ['2.20']);
  assert.deepEqual(hits(-17, 7.47, -1, 0), []);
});

const { scene, camera, update, ready } = fixture();
camera.position.set(-1.54, 1.73, 4.81);
camera.lookAt(0, 1.49, 0);
update(camera);
await ready;

// Include the entire foundation, vaulted roof and west stoop.
const wings = [
  new Box3(new Vector3(-19.2, -4, -6), new Vector3(6, 6.5, 10.2)),
  new Box3(new Vector3(-18, -4, 10.2), new Vector3(6, 6.5, 17.8)),
  new Box3(new Vector3(-12, -4, 17.8), new Vector3(6, 6.5, 19.5)),
  new Box3(new Vector3(-21.2, -4, 6.1), new Vector3(-19.2, 6.5, 10.1)),
];

test('trunks, branches, fine shoots and rocks clear the house by 30 cm', () => {
  scene.updateMatrixWorld();
  const clearance = wings.map((box) => box.clone().expandByScalar(0.3));
  const triangle = new Triangle();
  const matrix = new Matrix4();
  function check(mesh) {
    const { index, attributes: { position } } = mesh.geometry;
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(i, matrix);
        matrix.premultiply(mesh.matrixWorld);
      } else matrix.copy(mesh.matrixWorld);
      for (let j = 0; j < index.count; j += 3) {
        triangle.a.fromBufferAttribute(position, index.getX(j)).applyMatrix4(matrix);
        triangle.b.fromBufferAttribute(position, index.getX(j + 1)).applyMatrix4(matrix);
        triangle.c.fromBufferAttribute(position, index.getX(j + 2)).applyMatrix4(matrix);
        for (const box of clearance) {
          assert.ok(!box.intersectsTriangle(triangle), mesh.name || 'Fir shoots');
        }
      }
    }
  }
  for (const name of ['Near forest', 'Rocks', 'Shore cobbles']) check(scene.getObjectByName(name));
  const boughs = scene.getObjectsByProperty('name', 'Fir boughs');
  const stands = scene.getObjectsByProperty('isLOD', true);
  assert.ok(boughs.length > 0 && stands.length === boughs.length);
  for (const mesh of boughs) check(mesh);
  for (const stand of stands) check(stand.levels[0].object);
});

test('grade stays just below the entire house and stoop, including the corners', () => {
  const shore = scene.getObjectByName('Shore');
  const { position } = shore.geometry.attributes;
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.set(position.getX(i), 0, position.getZ(i));
    if (wings.some((box) => box.containsPoint(point))) {
      assert.ok(position.getY(i) < 0 && position.getY(i) > -0.5);
    }
  }
  // Check the actual surface between vertices, including the steps in the plan.
  const ray = new Raycaster();
  ray.ray.direction.set(0, -1, 0);
  for (const { min, max } of wings) {
    for (const x of [min.x, max.x]) {
      for (const z of [min.z, max.z]) {
        ray.ray.origin.set(x, 1, z);
        const ground = ray.intersectObject(shore)[0];
        assert.ok(ground && ground.point.y < 0 && ground.point.y > -0.5, `grade at ${x}, ${z}`);
      }
    }
  }
});

test('the new stands have roots in the ground on both wings', () => {
  const trunks = scene.getObjectByName('Near forest');
  const shore = scene.getObjectByName('Shore');
  const ray = new Raycaster();
  const matrix = new Matrix4();
  const root = new Vector3();
  let west = 0, south = 0;
  ray.ray.direction.set(0, -1, 0);
  for (let i = 0; i < trunks.count; i++) {
    trunks.getMatrixAt(i, matrix);
    root.setFromMatrixPosition(matrix);
    ray.ray.origin.set(root.x, 1, root.z);
    const ground = ray.intersectObject(shore)[0].point.y;
    assert.ok(root.y <= ground && ground - root.y < 0.25);
    if (root.x < -21.2) west++;
    if (root.z > 19.5) south++;
  }
  assert.ok(west > 0 && south > 0);
});

test('the far forest uses a single instanced mesh', () => {
  const batches = scene.getObjectsByProperty('name', 'Far forest');
  assert.equal(batches.length, 1);
  const [woods] = batches;
  assert.ok(woods.isInstancedMesh && woods.count > 1000);
  assert.equal(woods.geometry.index.count, 6);
});

test('the far shore scatters individual firs from across the atlas', () => {
  const woods = scene.getObjectByName('Far forest');
  const matrix = new Matrix4();
  const scale = new Vector3();
  const tiles = new Set();
  for (let i = 0; i < woods.count; i++) {
    woods.getMatrixAt(i, matrix);
    scale.setFromMatrixScale(matrix);
    assert.ok(scale.x < scale.y);
    tiles.add(woods.geometry.attributes.firTile.getX(i));
  }
  assert.ok(tiles.size > 1);
  assert.deepEqual(tiles, new Set(Array.from({ length: firVariants }, (_, i) => i)));
});

test('the shallow water follows the terrain on both sides of the lake', () => {
  const lake = scene.getObjectByName('Lake');
  const shore = scene.getObjectByName('Shore').geometry;
  const { position } = shore.attributes;
  assert.equal(lake.geometry.attributes.position, position);

  // Every triangle crossing the waterline needs both its ground and its water surface.
  const water = new Set();
  const indices = lake.geometry.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    water.add(indices.subarray(i, i + 3).join());
  }
  const banks = new Set();
  for (let i = 0; i < shore.index.count; i += 3) {
    const face = shore.index.array.subarray(i, i + 3);
    const heights = Array.from(face, (v) => position.getY(v) - lake.position.y);
    if (Math.min(...heights) >= 0 || Math.max(...heights) <= 0) continue;
    assert.ok(water.has(face.join()));
    const a = face[0];
    banks.add(Math.hypot(position.getX(a), position.getZ(a)) < 46 ? 'near' : 'far');
  }
  assert.equal(banks.size, 2);
});

test('lab and house views have a gentle beach and no abrupt shoulder', () => {
  const shore = scene.getObjectByName('Shore');
  const level = scene.getObjectByName('Lake').position.y;
  const ray = new Raycaster();
  for (const [x, z, yaw, labDistance] of [
    [2.43, -5.1, 0.346, 16.8],
    [5.16, -1.08, 1.54, 16],
    [-15, -5.1, 0],
    [-9, -5.1, 0],
    [-18.2, -2.7, -Math.PI / 2],
    [-18.2, 3.6, -Math.PI / 2],
    [-17, 15.6, -Math.PI / 2],
    [-15, 16.8, Math.PI],
    [-9, 18.5, Math.PI],
    [-4, 18.5, Math.PI],
    [0, 18.5, Math.PI],
    [4, 18.5, Math.PI],
    [5, 9.5, Math.PI / 2],
    [5, 15.8, Math.PI / 2],
  ]) {
    const origin = new Vector3(x, level, z);
    const direction = new Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
    // Cast back from open water to find the actual edge of the rendered mesh.
    ray.set(origin.clone().addScaledVector(direction, 25), direction.clone().negate());
    const distance = 25 - ray.intersectObject(shore)[0].distance;
    if (labDistance) assert.ok(Math.abs(distance - labDistance) < 0.1);
    else assert.ok(distance > 13 && distance < 24);
    let previous = level;
    for (let d = 1; d < distance - 1; d++) {
      ray.ray.origin.copy(origin).addScaledVector(direction, distance - d).y = 1;
      ray.ray.direction.set(0, -1, 0);
      const y = ray.intersectObject(shore)[0].point.y;
      assert.ok(y - previous < 0.35);
      if (d === 5) assert.ok(y - level > 0.4 && y - level < 0.7);
      previous = y;
    }
  }
});

function waterline() {
  const shore = scene.getObjectByName('Shore').geometry;
  const level = scene.getObjectByName('Lake').position.y;
  const edges = [];
  for (let i = 0; i < shore.index.count; i += 3) {
    const face = shore.index.array.subarray(i, i + 3);
    const points = [];
    for (let j = 0; j < 3; j++) {
      const a = face[j],
        b = face[(j + 1) % 3];
      const p = shore.attributes.position;
      if (p.getY(a) > level === p.getY(b) > level) continue;
      const start = new Vector3().fromBufferAttribute(p, a);
      const end = new Vector3().fromBufferAttribute(p, b);
      points.push(start.lerp(end, (level - start.y) / (end.y - start.y)));
    }
    if (points.length === 2) edges.push(new Line3(...points));
  }
  return edges;
}

const edges = waterline();

test('at least twelve metres of water separate the island from the far shore', () => {
  const near = [], far = [];
  for (const edge of edges) {
    const { x, z } = edge.start;
    (Math.hypot(x, z) < 46 ? near : far).push(edge);
  }
  assert.ok(near.length && far.length);
  const closest = new Vector3();
  for (const edge of near) {
    assert.ok(wings.every((box) => box.distanceToPoint(edge.start) > 10));
    for (const other of far) {
      assert.ok(other.closestPointToPoint(edge.start, true, closest).distanceTo(edge.start) > 12);
      assert.ok(edge.closestPointToPoint(other.start, true, closest).distanceTo(other.start) > 12);
    }
  }
});

test('every near and far trunk clears the nearest waterline by five metres', () => {
  const level = scene.getObjectByName('Lake').position.y;
  const matrix = new Matrix4(),
    root = new Vector3(),
    closest = new Vector3();
  for (const name of ['Near forest', 'Far forest']) {
    const mesh = scene.getObjectByName(name);
    assert.ok(mesh.count > 0);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      root.setFromMatrixPosition(matrix).y = level;
      assert.ok(
        edges.every((edge) => edge.closestPointToPoint(root, true, closest).distanceToSquared(root) >= 25),
      );
    }
  }
});

test('equal-height firs have distinct crowns wrapping all the way around their trunks', () => {
  const grove = new Scene();
  const trees = [-10, 10].map((x) => ({ x, y: 0, z: 0, h: 6 }));
  let seed = 19;
  plantFirs(grove, trees, new Texture(), () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  });

  // Measure the permanent silhouette in twelve directions, without the close-up shoots.
  const profiles = trees.map(({ x }) => {
    const radius = Array(12).fill(0);
    for (const mesh of grove.getObjectsByProperty('name', 'Fir boughs')) {
      const { position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const dx = position.getX(i) - x, dz = position.getZ(i);
        if (Math.abs(dx) > 4) continue;
        const sector = Math.floor((Math.atan2(dz, dx) / Math.PI + 1) * 6) % 12;
        radius[sector] = Math.max(radius[sector], Math.hypot(dx, dz));
      }
    }
    assert.ok(radius.every((r) => r > 0.6));
    return radius;
  });
  assert.notDeepEqual(profiles[0], profiles[1]);
});

test('a walk from the entrance to the window adds detail to the nearest trees', () => {
  scene.updateMatrixWorld();
  const stands = scene.getObjectsByProperty('isLOD', true).filter((stand) => stand.position.z < -9);
  function detailed(x, z) {
    camera.position.set(x, 1.73, z);
    camera.updateMatrixWorld();
    for (const stand of stands) stand.update(camera);
    return stands.filter((stand) => stand.levels[0].object.visible).length;
  }
  assert.ok(detailed(-1.54, 4.81) < detailed(2, -5));
});
