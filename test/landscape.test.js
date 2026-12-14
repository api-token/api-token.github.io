import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Line3, Matrix4, PerspectiveCamera, Raycaster, Scene, Texture, Vector3 } from 'three';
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

const { scene, camera, update, ready } = fixture();
camera.position.set(-1.54, 1.73, 4.81);
camera.lookAt(0, 1.49, 0);
update(camera);
await ready;

test('terrain clears the floor and the far forest uses a single instanced mesh', () => {
  const { position } = scene.getObjectByName('Shore').geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (Math.max(Math.abs(position.getX(i)), Math.abs(position.getZ(i))) <= 6) {
      assert.ok(position.getY(i) < 0);
    }
  }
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
    banks.add(Math.hypot(position.getX(a), position.getZ(a)) < 32 ? 'near' : 'far');
  }
  assert.equal(banks.size, 2);
});

test('the two window views have a gentle beach and no abrupt shoulder', () => {
  const shore = scene.getObjectByName('Shore');
  const level = scene.getObjectByName('Lake').position.y;
  const ray = new Raycaster();
  for (const [x, z, yaw] of [
    [2.43, -5.1, 0.346],
    [5.16, -1.08, 1.54],
  ]) {
    const origin = new Vector3(x, level, z);
    const direction = new Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
    // Cast back from open water to find the actual edge of the rendered mesh.
    ray.set(origin.clone().addScaledVector(direction, 25), direction.clone().negate());
    const distance = 25 - ray.intersectObject(shore)[0].distance;
    assert.ok(distance > 15 && distance < 19);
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

test('every near and far trunk clears the nearest waterline by five metres', () => {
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
  assert.ok(edges.length > 0);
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
