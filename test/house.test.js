import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHouse } from '../src/house.js';

async function model(name) {
  const file = await readFile(new URL('../public/models/' + name + '.glb', import.meta.url));
  return (await new GLTFLoader().parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '',
  )).scene;
}
const lab = await model('observatory');
const house = await model('house');

function fixture() {
  const room = lab.clone();
  const camera = new PerspectiveCamera(64, 1.6, 0.03, 150);
  const button = { firstElementChild: {} };
  let loads = 0;
  const walk = createHouse(room, async () => { loads++; return house.clone(); }, () => {});
  function face(x, z, tx, tz) {
    camera.position.set(x, 1.73, z);
    camera.lookAt(tx, 1.6, tz);
    walk.update(camera, button);
    return button.hidden ? null : button.firstElementChild.textContent;
  }
  const step = (instant = true) => walk.animate(0.05, camera.position, instant);
  async function enter() {
    assert.equal(face(0, 3, 0, 6), 'Open lab doors');
    await walk.toggle();
    assert.ok(step());
    room.updateMatrixWorld();
  }
  return { room, walk, camera, face, step, enter, loads: () => loads };
}

test('the closed lab stays self-contained until the doors are used', async () => {
  const { room, walk, camera, face, step, loads } = fixture();
  assert.equal(face(-1.54, 4.81, 0, 0), null);
  assert.equal(loads(), 0);
  assert.ok(walk.blocked(0, 5.74));
  face(0, 3, 0, 6);
  const opening = walk.toggle();
  await walk.toggle();
  await opening;
  assert.equal(loads(), 1);
  assert.ok(step(false));
  const east = room.getObjectByName('EastDoor');
  assert.ok(east.rotation.y > 0 && east.rotation.y < Math.PI / 2);
  assert.equal(east.rotation.y, -room.getObjectByName('WestDoor').rotation.y);
  assert.ok(walk.blocked(0, 6));
  assert.ok(step());
  assert.ok(!walk.blocked(0, 6));
  assert.ok(walk.blocked(1.1, 6.95));
  assert.ok(walk.update(camera, { firstElementChild: {} }).length > 0);
  assert.equal(face(0, 8.2, 0, 6), 'Close lab doors');
  assert.ok(walk.tap(east.children[0]));
  step();
  assert.ok(walk.blocked(0, 6));
  assert.ok(room.getObjectByName('Walls').parent.visible);
  await walk.toggle();
  step();
  assert.equal(loads(), 1);
});

test('swing and pocket doors wait for the walker, including with reduced motion', async () => {
  const { face, step, enter, walk } = fixture();
  await enter();
  assert.equal(face(0, 6.59, 0, 6), 'Close lab doors');
  await walk.toggle();
  assert.ok(!step());
  assert.ok(!walk.blocked(0, 6.59));
  face(0, 8.65, 0, 6);
  assert.ok(step());
  assert.ok(walk.blocked(0, 6));
  assert.equal(face(-11.5, 3.6, -13.2, 3.6), 'Open bathroom');
  await walk.toggle();
  step();
  face(-13, 3.6, -13.2, 3.6);
  await walk.toggle();
  for (let i = 0; i < 20; i++) step(false);
  assert.ok(!walk.blocked(-13, 3.6));
  face(-14, 3.6, -13.2, 3.6);
  step();
  assert.ok(walk.blocked(-13.2, 3.6));
  assert.equal(face(-10.2, 0.65, -12.5, 1.2), null);
});

test('the house has continuous walkable routes through every room and back to the lab', async () => {
  const { face, step, walk, room, enter } = fixture();
  await enter();
  for (const [name, x, z] of [['bathroom', -13.2, 3.62], ['powder room', -9.6, 5.29], ['laundry', -9.6, 2]]) {
    assert.ok(walk.blocked(x, z));
    assert.equal(face(-11.4, z, x, z), 'Open ' + name);
    await walk.toggle();
    step();
    assert.ok(!walk.blocked(x, z));
  }
  room.updateMatrixWorld();
  // Flood the same collision model used for WASD and the touch stick.
  const cells = new Set();
  const key = (i, j) => 1000 * i + j;
  const queue = [[0, 18]];
  const spacing = 0.15;
  for (let i = 0; i < queue.length; i++) {
    const [u, v] = queue[i];
    if (cells.has(key(u, v)) || walk.blocked(u * spacing, v * spacing)) continue;
    assert.ok(u * spacing > -19.2 && u * spacing < 6 && v * spacing > -6 && v * spacing < 19.5,
      'escaped at ' + [u * spacing, v * spacing]);
    cells.add(key(u, v));
    queue.push([u + 1, v], [u - 1, v], [u, v + 1], [u, v - 1]);
  }
  for (const [name, x, z] of [
    ['lab threshold', 0, 6], ['great room', 0, 8], ['lake seat', 0, 18], ['lake windows', -2.8, 18.85],
    ['gallery', -11.4, 8], ['entrance', -18.2, 7.5], ['dining passage', -6, 17.3],
    ['dining', -7.1, 16.2], ['kitchen', -15.6, 11.3], ['hall', -11.4, 3.62],
    ['main', -12.44, 0], ['guest', -10.28, 0], ['bathroom', -14, 3.62],
    ['laundry', -8.8, 2], ['powder room', -8.8, 5.29],
  ]) {
    assert.ok(cells.has(key(Math.round(x / spacing), Math.round(z / spacing))), name);
    for (const sign of [1, -1]) {
      const ray = new Raycaster(new Vector3(x, 1.73, z), new Vector3(0, sign, 0), 0, 5);
      const [hit] = ray.intersectObject(room);
      assert.ok(hit, name + (sign > 0 ? ' ceiling' : ' floor'));
      if (sign < 0) assert.ok(Math.abs(hit.point.y) < 0.09, name + ' floor level');
    }
  }
});
