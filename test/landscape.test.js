import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Scene, Texture } from 'three';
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
  const woods = scene.getObjectByName('Far forest');
  assert.ok(woods.isInstancedMesh && woods.count > 1000);
  assert.equal(woods.geometry.index.count, 6);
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
