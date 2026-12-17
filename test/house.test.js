import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Box3, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createHouse } from '../src/house.js';
import { addMirrors } from '../src/mirrors.js';

async function model(name) {
  const file = await readFile(new URL('../public/models/' + name + '.glb', import.meta.url));
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '',
  )).scene;
}
const lab = await model('observatory');
const house = await model('house');

function fixture(prepare) {
  const room = lab.clone();
  const camera = new PerspectiveCamera(64, 1.6, 0.03, 150);
  const button = { firstElementChild: {} };
  let loads = 0, updates = 0;
  const walk = createHouse(room, async () => {
    const model = house.clone();
    loads++;
    prepare?.(model, loads);
    return model;
  }, () => { updates++; });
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
  return { room, walk, camera, face, step, enter, loads: () => loads, updates: () => updates };
}

test('seeing the lab doors dismisses the hint even beyond interaction range', () => {
  const { walk, camera, loads } = fixture();
  const hint = { hidden: false }, button = { firstElementChild: {} };
  camera.position.set(-1.54, 1.73, 4.81);
  camera.lookAt(0, 1.49, 0);
  walk.update(camera, button, hint);
  assert.equal(hint.hidden, false);
  camera.position.set(0, 1.73, -2);
  camera.lookAt(0, 1.6, 6);
  walk.update(camera, button, hint);
  assert.ok(hint.hidden && button.hidden);
  assert.equal(loads(), 0);
});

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

test('a failed house download leaves the lab intact and the door offers a retry', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { face, walk, step, loads } = fixture((_, attempt) => {
    if (attempt === 1) throw new Error('offline');
  });
  face(0, 3, 0, 6);
  const first = walk.toggle();
  assert.equal(face(0, 3, 0, 6), 'Opening house…');
  await first;
  assert.equal(face(0, 3, 0, 6), 'Retry opening house');
  assert.ok(!step() && walk.blocked(0, 6));
  await walk.toggle();
  assert.equal(loads(), 2);
  assert.ok(step() && !walk.blocked(0, 6));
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

test('a walker caught between closing lab doors can reopen them while facing the lake', async () => {
  const { face, walk, step, enter } = fixture();
  await enter();
  face(0, 6.55, 0, 6);
  await walk.toggle();
  for (let i = 0; i < 20; i++) step(false);
  assert.ok(!walk.blocked(0, 6.55));
  assert.ok(walk.blocked(0, 6.65));
  assert.equal(face(0, 6.55, 0, 12), 'Open lab doors');
  await walk.toggle();
  for (let i = 0; i < 20; i++) step(false);
  for (let z = 6.55; z <= 8; z += 0.05) assert.ok(!walk.blocked(0, z));
  assert.equal(face(0, 8, 0, 12), null);
});

test('a walker facing away can reverse a stalled opening after switching to reduced motion', async () => {
  const { face, walk, step, enter } = fixture();
  await enter();
  face(0, 8, 0, 6);
  await walk.toggle();
  step();
  face(0, 6.55, 0, 6);
  await walk.toggle();
  assert.ok(step(false));
  assert.ok(!step());
  assert.equal(face(0, 6.55, 0, 12), 'Close lab doors');
  await walk.toggle();
  assert.ok(step());
  assert.equal(face(0, 6.55, 0, 6), 'Open lab doors');
  assert.ok(!walk.blocked(0, 6.65));
});

test('the walk to the record player follows the curved side of the grand piano', async () => {
  const { walk, enter } = fixture();
  await enter();
  // Approach from the lab doors and walk along the face of the music cabinet.
  for (let x = 1.8; x <= 4.6; x += 0.05) {
    for (let z = 7.05; z <= 7.9; z += 0.05) {
      assert.ok(!walk.blocked(x, z), 'blocked aisle at ' + [x, z]);
    }
  }
  assert.ok(!walk.blocked(3.4, 8), 'space in the bend opposite the turntable');
  assert.ok(walk.blocked(3.4, 6.9), 'music cabinet');
  assert.ok(walk.blocked(2.8, 8), 'rounded tail');
  assert.ok(walk.blocked(3.4, 8.2), 'curved rim');
  assert.ok(walk.blocked(4.9, 8.8), 'keyboard');
});

test('tied drapes stop the walker but leave a path behind the reading chair', async () => {
  const { walk, enter } = fixture();
  await enter();
  assert.ok(walk.blocked(5.064, 19.163), 'south tieback');
  assert.ok(walk.blocked(-18.865, -4.775), 'west bedroom folds');
  for (let x = 3.5; x <= 5.4; x += 0.05) {
    for (const z of [18.88, 19]) assert.ok(!walk.blocked(x, z), 'behind chair at ' + [x, z]);
  }
  assert.ok(!walk.blocked(5.6, 18.88), 'turn past the corner post');
  assert.ok(!walk.blocked(4.5, 19.15), 'beside the drape');
  assert.ok(!walk.blocked(-18.85, -4.25), 'beside the bedroom drape');
});

test('the bath shade screens the shower from the west bank and leaves the upper view open', () => {
  house.updateMatrixWorld();
  const bank = new Vector3(-20.69, 1.73, 6.64);
  for (const y of [1.25, 1.73, 2.1, 2.3]) {
    const direction = new Vector3(-16.93, y, 1.96).sub(bank).normalize();
    const glass = (-19.2 - bank.x) / direction.x;
    const ray = new Raycaster(bank, direction, glass + 0.02, glass + 0.4);
    assert.ok(ray.intersectObject(house).length, 'clear sightline to stall at ' + y);
  }
  const upper = new Raycaster(new Vector3(-18.7, 2.32, 4.3), new Vector3(-1, 0, 0), 0, 0.48);
  assert.equal(upper.intersectObject(house).length, 0);
});

test('the wide bedroom shades are raised above the mountain views', () => {
  house.updateMatrixWorld();
  for (const [x, z, dx, dz] of [[-18.7, -2.58, -1, 0], [-8.7, -5.5, 0, -1]]) {
    const ray = new Raycaster(new Vector3(x, 2.9, z), new Vector3(dx, 0, dz), 0, 0.48);
    assert.ok(ray.intersectObject(house).length, 'missing shade at ' + [x, z]);
    ray.ray.origin.y = 1.73;
    assert.equal(ray.intersectObject(house).length, 0, 'blocked view at ' + [x, z]);
  }
});

test('the shower is walkable through the opening and bounded by the glass', async () => {
  const { walk, enter } = fixture();
  await enter();
  for (const x of [-17.25, -17.02]) {
    for (let z = 3.1; z > 1.85; z -= 0.05) {
      assert.ok(!walk.blocked(x, z), 'blocked shower entry at ' + [x, z]);
    }
  }
  for (const x of [-17.31, -16.55]) {
    for (let z = 1.85; z < 2.33; z += 0.05) {
      assert.ok(!walk.blocked(x, z), 'blocked alongside the glass at ' + [x, z]);
    }
  }
  assert.ok(walk.blocked(-17.4, 2), 'west glass');
  assert.ok(walk.blocked(-16.46, 2), 'east glass');
  assert.ok(walk.blocked(-16.6, 2.45), 'glass return');
  assert.ok(walk.blocked(-17, 1.57), 'tiled back');
  assert.equal(walk.floorHeight(-17.1, 2.7), 0);
  assert.ok(Math.abs(walk.floorHeight(-17.1, 2.6) - 0.086) < 0.001);
  assert.ok(Math.abs(walk.floorHeight(-17.1, 1.9) - 0.072) < 0.001);
});

test('both laundry machines have leveling room and space for hoses behind them', () => {
  house.updateMatrixWorld();
  const ray = new Raycaster();
  for (const x of [-8.396, -9.086]) {
    ray.ray.origin.set(x, 0.8755, 3.1);
    ray.ray.direction.set(0, 1, 0);
    const slab = ray.intersectObject(house)[0].point.y;
    ray.ray.direction.set(0, -1, 0);
    const top = ray.intersectObject(house)[0].point.y;
    assert.ok(top > 0.83 && slab - top >= 0.03, 'machine top and slab ' + [top, slab]);

    ray.ray.origin.set(x, 0.5, 3.6);
    ray.ray.direction.set(0, 0, -1);
    const rear = ray.intersectObject(house)[0].point.z;
    assert.ok(rear > 3.35 && rear < 3.5, 'machine rear at ' + rear);
  }
});

test('the shower tray falls toward a recessed drain', () => {
  house.updateMatrixWorld();
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.18);
  function height(z) {
    ray.ray.origin.set(-16.91, 0.2, z);
    return ray.intersectObject(house)[0].point.y;
  }
  const low = height(1.51);
  assert.ok(Math.abs(height(2.51) - low - 0.02) < 0.001, '2% fall toward the back');
  assert.ok(height(1.488) < low, 'grate below the tray');
  assert.ok(height(1.474) < height(1.488), 'open drain slots');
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
  assert.ok(walk.blocked(-19.2, 8.1), 'former entrance is now a window');
  assert.ok(walk.blocked(-15.25, 8.1), 'dining table');
  assert.ok(walk.blocked(-6.48, 13.25), 'hall tree');
  assert.ok(walk.blocked(-6, 16.3), 'narrowed gallery opening to the great room');
  assert.ok(walk.blocked(-9, 10.2), 'north gallery wall');
  assert.ok(walk.blocked(-9, 19.5));
  assert.equal(face(-9, 18, -9, 19.5), 'Open porch doors');
  await walk.toggle();
  step();
  assert.ok(!walk.blocked(-9, 19.5));
  room.updateMatrixWorld();
  // Flood the same collision model used for WASD and the touch stick.
  const cells = new Set();
  const key = (i, j) => 1000 * i + j;
  const queue = [[0, 18]];
  const spacing = 0.15;
  for (let i = 0; i < queue.length; i++) {
    const [u, v] = queue[i];
    if (cells.has(key(u, v)) || walk.blocked(u * spacing, v * spacing)) continue;
    const x = u * spacing, z = v * spacing;
    const inside = x > -19.2 && x < 6 && z > -6 && z < 19.5;
    const porch = x > -11 && x < -7 && z >= 19.5 && z < 21.5;
    assert.ok(inside || porch, 'escaped at ' + [x, z]);
    cells.add(key(u, v));
    queue.push([u + 1, v], [u - 1, v], [u, v + 1], [u, v - 1]);
  }
  for (const [name, x, z] of [
    ['lab threshold', 0, 6], ['great room', 0, 8], ['record player', 3.4, 7.65],
    ['lake seat', 0, 18], ['lake windows', -2.8, 18.85],
    ['covered porch', -9, 20.6], ['gallery center', -8.1, 14.1], ['gallery passage', -6, 17.3],
    ['entrance', -9, 18], ['dining passage', -6, 7.95], ['hall turn', -11.4, 8],
    ['gallery to dining', -7.32, 10.2], ['gallery to kitchen', -10.2, 15.65],
    ['coffee bar aisle', -11.8, 13.6], ['porch recess', -10.55, 18.5],
    ['dining window seat', -18, 8.1], ['dining', -12, 8.1], ['kitchen', -15.6, 11.3], ['hall', -11.4, 3.62],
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
  // Keep the aisle between the print cabinet and hall tree clear up to the bench.
  for (let x = -9.15; x <= -7.2; x += spacing) {
    for (let z = 11.4; z <= 18.4; z += spacing) {
      assert.ok(!walk.blocked(x, z), 'gallery obstruction at ' + [x, z]);
    }
  }
  // Walk from the gallery to dining past the coffee bar, clear of the cook.
  for (let x = -11.8; x <= -8.55; x += spacing) {
    assert.ok(!walk.blocked(x, 15.65), 'kitchen entry at ' + x);
  }
  for (let z = 15.65; z >= 8.1; z -= spacing) {
    assert.ok(!walk.blocked(-11.8, z), 'coffee bar aisle at ' + z);
  }
});

test('all three lake transoms are clear up to the fanlight base', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, 1), 0, 0.7);
  for (const x of [-4.1 / 3, 0, 4.1 / 3]) {
    for (const y of [3.73, 3.95, 4.02, 4.09]) {
      ray.ray.origin.set(x, y, 19);
      assert.equal(ray.intersectObject(walls).length, 0, `blocked transom at x=${x}, y=${y}`);
    }
    ray.ray.origin.set(x, 4.15, 19);
    assert.ok(ray.intersectObject(walls).length, 'missing head at x=' + x);
  }
});

test('the piano and reading bays have clear glass from sill to transom', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  const ray = new Raycaster(new Vector3(), new Vector3(1, 0, 0), 0, 0.7);
  for (const [start, end] of [[6.93, 10.63], [14.93, 18.56]]) {
    // Sample each light on both sides of its centre, clear of the muntins.
    for (let pane = 0; pane < 3; pane++) {
      for (const offset of [0.28, 0.5, 0.72]) {
        const z = start + (pane + offset) * (end - start) / 3;
        for (const y of [0.75, 1.73, 2.94, 3.32]) {
          ray.ray.origin.set(5.5, y, z);
          assert.equal(ray.intersectObject(walls).length, 0, `blocked window at y=${y}, z=${z}`);
        }
      }
    }
  }
});

function meshUnder(name) {
  const node = house.getObjectByName(name);
  assert.ok(node, name);
  const mesh = node.getObjectByProperty('isMesh', true);
  assert.ok(mesh, name + ' mesh');
  return mesh;
}

test('the oven handles have a two-cook aisle to the island', () => {
  house.updateMatrixWorld();
  const origin = new Vector3(-16.5, 0.939, 13.58);
  const [handle] = new Raycaster(origin, new Vector3(-1, 0, 0)).intersectObject(house);
  const [island] = new Raycaster(origin, new Vector3(1, 0, 0)).intersectObject(house);
  assert.ok(handle && Math.abs(handle.point.x + 17.122) < 0.005, 'lower oven pull');
  assert.ok(island && island.point.x < -15, 'west end of island');
  assert.ok(island.distance + handle.distance >= 1.22);
});

test('the coffee bar faces the island across a clear working aisle', () => {
  house.updateMatrixWorld();
  const origin = new Vector3(-11.8, 0.93, 13.58);
  const [island] = new Raycaster(origin, new Vector3(-1, 0, 0)).intersectObject(house);
  const [counter] = new Raycaster(origin, new Vector3(1, 0, 0)).intersectObject(house);
  assert.ok(island && Math.abs(island.point.x + 12.54) < 0.005, 'east end of island');
  assert.ok(counter && Math.abs(counter.point.x + 11.06) < 0.005, 'coffee counter');
  assert.ok(counter.distance + island.distance >= 1.22);
});

test('both ovens show the rack rails behind glass and in front of the enamel', () => {
  house.updateMatrixWorld();
  const inward = new Raycaster(new Vector3(), new Vector3(-1, 0, 0));
  function throughGlass(height) {
    inward.ray.origin.set(-16.5, height, 13.58);
    const [pane, inside] = inward.intersectObject(house);
    const { transparent, opacity } = pane.object.material;
    assert.ok(transparent && opacity > 0 && opacity < 1, 'tinted pane at ' + height);
    assert.ok(inside.distance > pane.distance + 0.005, 'recess at ' + height);
    return inside.distance;
  }
  for (const bottom of [0.54, 1.138]) {
    const back = throughGlass(bottom + 0.175);
    for (const rail of [0.139, 0.211]) assert.ok(throughGlass(bottom + rail) < back - 0.003);
  }
});

test('the grocery counter beside the fridge is clear to the back of a shopping bag', () => {
  house.updateMatrixWorld();
  for (const z of [12.48, 12.76, 13.04]) {
    const inward = new Raycaster(new Vector3(-16.9, 1.2, z), new Vector3(-1, 0, 0));
    const [back] = inward.intersectObject(house);
    assert.ok(back && back.point.x < -17.68, 'clear recess at ' + z);
    for (const x of [-17.22, -17.66]) {
      const down = new Raycaster(new Vector3(x, 1.4, z), new Vector3(0, -1, 0));
      const [counter] = down.intersectObject(house);
      assert.ok(counter && Math.abs(counter.point.y - 0.94) < 0.003, 'counter at ' + [x, z]);
    }
  }
});

test('pocket doors have a solid receiving jamb and an open pocket', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  const doors = house.children.filter((obj) => obj.userData.slide);
  assert.equal(doors.length, 5);
  for (const door of doors) {
    const [x0, z0, x1, z1, dx, dz] = door.userData.slide;
    const travel = new Vector3(dx, 0, dz).normalize();
    const across = new Vector3(-travel.z, 0, travel.x);
    const half = Math.max(x1 - x0, z1 - z0) / 2;
    for (const y of [0.06, 1.73]) {
      const center = new Vector3((x0 + x1) / 2, y, (z0 + z1) / 2);
      for (const offset of [-0.018, 0.018]) {
        const origin = center.clone().addScaledVector(across, offset);
        const pocket = new Raycaster(origin, travel, 0, half + Math.hypot(dx, dz));
        assert.equal(pocket.intersectObject(walls).length, 0, door.name);
      }
      const stop = new Raycaster(center, travel.clone().negate(), 0, half + 0.025);
      const [hit] = stop.intersectObject(walls);
      assert.ok(hit && hit.distance >= half + 0.005, door.name + ' receiving jamb at ' + y);
    }
  }
});

test('the lab lining meets the great room at the head and both jambs', () => {
  const frame = [lab.getObjectByName('Architecture'), house.getObjectByName('Walls')];
  lab.updateMatrixWorld();
  house.updateMatrixWorld();
  for (const z of [6.069, 6.071, 6.075, 6.079, 6.081]) {
    for (const side of [-1, 0, 1]) {
      const origin = side ? new Vector3(side * 1.12, 1.73, z) : new Vector3(0, 2.99, z);
      const ray = new Raycaster(origin, new Vector3(side, side ? 0 : 1, 0), 0, 0.103);
      const [hit] = ray.intersectObjects(frame);
      assert.ok(hit && hit.distance > 0.099, `lab return at z=${z}, side=${side}`);
    }
  }
});

test('chair rails stop outside the door casing', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  for (const [x, z, dx, dz] of [
    [-12.234, 6, 0, 1], [-10.566, 6, 0, -1],
    [-13.024, 1.2, 0, 1], [-11.956, 1.2, 0, -1], [-9.6, 1.476, 1, 0],
  ]) {
    const dir = new Vector3(dx, 0, dz);
    const origin = new Vector3(x, 0.842, z).addScaledVector(dir, -0.25);
    const ray = new Raycaster(origin, dir, 0, 0.2);
    const [rail] = ray.intersectObject(walls);
    ray.ray.origin.y = 1;
    const [jamb] = ray.intersectObject(walls);
    assert.ok(rail && jamb && Math.abs(rail.distance - jamb.distance) < 0.001, `casing at ${x}, ${z}`);
  }
});

test('the powder room crown stands proud of the service lining up to the ceiling', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  for (const z of [3.89, 4.86, 5.83]) {
    const ray = new Raycaster(new Vector3(-6.5, 3.638, z), new Vector3(1, 0, 0), 0, 0.4);
    const [hit] = ray.intersectObject(walls);
    assert.ok(hit && hit.point.x < -6.25, 'crown at z=' + z);
  }
  for (const z of [3.83, 5.89]) {
    const up = new Raycaster(new Vector3(-6.22, 3.2, z), new Vector3(0, 1, 0), 0, 0.155);
    assert.equal(up.intersectObject(walls).length, 1, 'crown return at z=' + z);
  }
});

test('the kitchen opens into dining and the gallery partition screens the island', async () => {
  const { enter, walk } = fixture();
  await enter();
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  const south = new Raycaster(new Vector3(), new Vector3(0, 0, 1), 0, 0.7);
  for (let x = -16.5; x <= -10.75; x += 0.25) {
    assert.ok(!walk.blocked(x, 10.2), 'dining opening at ' + x);
    for (const y of [0.2, 1.73, 3.1]) {
      south.ray.origin.set(x, y, 9.85);
      assert.equal(south.intersectObject(walls).length, 0, 'partition at ' + [x, y]);
    }
  }
  for (const side of [-1, 1]) {
    const across = new Raycaster(new Vector3(), new Vector3(side, 0, 0), 0, 0.6);
    for (const z of [11, 13.66, 15.65, 17.25]) {
      const solid = z !== 15.65;
      assert.equal(walk.blocked(-10.2, z), solid, 'gallery collision at ' + z);
      for (const y of [0.4, 1.73, 2.86]) {
        across.ray.origin.set(-10.2 - side * 0.3, y, z);
        assert.equal(across.intersectObject(walls).length > 0, solid, 'gallery wall at ' + [z, y]);
      }
    }
  }
});

test('the kitchen wall meets the gallery return from both sides', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  for (const y of [0.5, 1.73, 3.1]) {
    const south = new Raycaster(new Vector3(-11.96, y, 17), new Vector3(0, 0, 1), 0, 0.8);
    const west = new Raycaster(new Vector3(-11, y, 18.12), new Vector3(-1, 0, 0), 0, 1);
    assert.ok(south.intersectObject(walls).length, 'kitchen side at ' + y);
    assert.ok(west.intersectObject(walls).length, 'gallery side at ' + y);
    const north = new Raycaster(new Vector3(-11, y, 18.12), new Vector3(0, 0, -1), 0, 0.4);
    assert.ok(north.intersectObject(walls).length, 'back of the porch recess at ' + y);
  }
});

test('the gallery return has an exterior face along the kitchen window view', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  const ray = new Raycaster(new Vector3(), new Vector3(1, 0, 0), 0, 0.5);
  for (const z of [17.95, 18.4, 18.9, 19.49]) {
    for (const y of [0.5, 1.73, 3.1]) {
      ray.ray.origin.set(-12.5, y, z);
      const [hit] = ray.intersectObject(walls);
      assert.ok(hit && hit.point.x < -12, `exposed gallery at y=${y}, z=${z}`);
    }
  }
});

test('hardwood continues into dining and the checkerboard stays inside the gallery', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  const caster = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.06);
  function floorSpan(x, z) {
    caster.ray.origin.set(x, 0.05, z);
    const [hit] = caster.intersectObject(walls);
    if (!hit) return; // A sample can land in a joint.
    const { a, b, c } = hit.face;
    const { geometry, matrixWorld } = hit.object;
    const xs = [a, b, c].map((j) =>
      new Vector3().fromBufferAttribute(geometry.attributes.position, j).applyMatrix4(matrixWorld).x);
    return [Math.min(...xs), Math.max(...xs)];
  }
  let crossings = 0;
  for (let i = 0; i < 11; i++) {
    const span = floorSpan(-6, 7.37 + (i + 0.5) * 2.51 / 11);
    if (span && span[0] < -6.01 && span[1] > -5.99) crossings++;
  }
  assert.ok(crossings >= 9, 'expected continuous boards into dining');
  for (const z of [11.15, 14.2, 17.4, 19.2]) {
    const edge = z > 17.8 ? -12 : -10.2;
    for (const x of [edge + 0.3, -8.7, -7.1]) {
      const [left, right] = floorSpan(x, z);
      assert.ok(left >= edge - 0.001 && right <= -5.999 && Math.abs(right - left - 0.595) < 0.002);
    }
    if (z < 17.8) assert.ok(floorSpan(-10.25, z)[1] <= -10.2, 'kitchen boards end at the partition');
  }
});

test('the packed house preserves its two UV layers and baked upholstery colours', () => {
  const { uv, uv1, position } = meshUnder('Walls').geometry.attributes;
  for (const layer of [uv, uv1]) {
    assert.equal(layer.count, position.count);
    for (let i = 0; i < layer.count; i++) {
      assert.ok(layer.getX(i) >= 0 && layer.getX(i) <= 1);
      assert.ok(layer.getY(i) >= 0 && layer.getY(i) <= 1);
    }
  }
  // The GLB exporter can prepend a white COLOR_0 to the real colour layer.
  let warm = 0, cool = 0;
  house.getObjectByName('Textiles').traverse((obj) => {
    if (!obj.isMesh) return;
    const { color, position } = obj.geometry.attributes;
    assert.equal(color.count, position.count);
    const before = warm + cool;
    for (let i = 0; i < color.count; i++) {
      const red = color.getX(i), blue = color.getZ(i);
      if (red > blue + 0.05) warm++;
      if (blue > red + 0.05) cool++;
    }
    assert.ok(warm + cool > before, obj.name + ' has a colour bake');
  });
  assert.ok(warm > 1000 && cool > 1000, 'furnishings have both warm and cool colours');
});

test('each vanity has its own reflection, with both arches sharing a pass', async () => {
  const { face, enter, room } = fixture((model) => addMirrors(model, true));
  await enter();
  const mirrors = room.getObjectsByProperty('isReflector', true);
  assert.equal(mirrors.length, 2);
  const visible = () => mirrors.filter((obj) => obj.visible);
  const glassAt = (x, z) => new Raycaster(new Vector3(x, 1.7, z), new Vector3(0, 0, -1), 0, 3)
    .intersectObjects(visible())[0]?.object;
  face(-14.77, 3.32, -14.77, 1.2);
  assert.equal(visible().length, 1);
  const double = visible()[0];
  assert.equal(glassAt(-15.43, 3.32), double);
  assert.equal(glassAt(-14.11, 3.32), double);
  assert.equal(glassAt(-14.77, 3.32), undefined, 'gap between arches');
  face(-8.41, 5.43, -8.84, 3.8);
  assert.equal(visible().length, 1);
  assert.notEqual(visible()[0], double);
  assert.equal(glassAt(-8.63, 5.43), visible()[0]);
  face(-11.4, 5, -11.4, 1.2);
  assert.deepEqual(visible(), []);
  for (const mirror of mirrors) mirror.dispose();
});

test('the vanity still reflects through the open bathroom door on entry and exit', async () => {
  const { face, enter, room, walk, step, camera } = fixture((model) => addMirrors(model, true));
  await enter();
  const mirrors = room.getObjectsByProperty('isReflector', true);
  const visible = () => mirrors.filter((obj) => obj.visible);
  const look = (x) => face(x, 3.819, -15.43, 1.34);
  assert.equal(face(-11.4, 3.62, -13.2, 3.62), 'Open bathroom');
  await walk.toggle();
  walk.animate(0.425, camera.position, false);
  look(-12.885);
  assert.equal(visible().length, 0, 'the moving leaf still covers the glass');
  walk.animate(0.2125, camera.position, false);
  look(-12.885);
  assert.equal(visible().length, 1, 'the first arch appears before the door stops');
  step();
  look(-14);
  const [vanity] = visible();
  assert.ok(vanity);
  for (const x of [-13.062, -12.885, -12.5, -12.885, -13.062]) {
    look(x);
    assert.ok(visible().length === 1 && visible()[0] === vanity, 'x = ' + x);
  }
  face(-12.885, 3.819, -11.4, 3.819);
  assert.equal(visible().length, 0, 'looking away');
  face(-12.885, 2.7, -15.43, 1.34);
  assert.equal(visible().length, 0, 'behind the wall');
  assert.equal(face(-12.6, 3.62, -13.2, 3.62), 'Close bathroom');
  await walk.toggle();
  step();
  look(-12.885);
  assert.equal(visible().length, 0, 'behind the closed door');
  look(-14);
  assert.equal(visible()[0], vanity, 'inside with the door closed');
  for (const mirror of mirrors) mirror.dispose();
});

test('turning away from the opening skips the hidden interior, then restores it on return', async () => {
  const { face, enter, room } = fixture();
  await enter();
  const interior = room.getObjectByName('Architecture').parent;
  const extension = room.getObjectByName('Walls').parent;
  face(0, 4, 0, 0);
  assert.equal(extension.visible, false);
  assert.equal(interior.visible, true);
  face(0, 4, 0, 10);
  assert.equal(extension.visible, true);
  face(0, 9, 0, 15);
  assert.equal(interior.visible, false);
  assert.equal(extension.visible, true);
  face(0, 9, 0, 4);
  assert.equal(interior.visible, true);
});

test('flames animate in sight of the hearth and pause away from the great room', async () => {
  const { face, enter, room, camera, walk } = fixture();
  await enter();
  const { material } = room.getObjectByName('Fire').getObjectByProperty('isMesh', true);
  const { time } = material.uniforms;
  face(-0.6, 15, -5.5, 12.85);
  assert.ok(walk.flicker(0.04, camera.position));
  assert.equal(time.value, 0.04);
  for (const pose of [[0, 13, 6, 13], [0, 4, -5, 13], [-9, 20.6, -5, 13], [-9, 14, -5, 13]]) {
    face(...pose);
    assert.ok(!walk.flicker(0.05, camera.position));
  }
  assert.equal(time.value, 0.04);
});

test('the hall clock runs from 10:08 only while in view', async () => {
  const { face, enter, room, camera, walk, step } = fixture();
  await enter();
  const tick = (seconds) => walk.flicker(seconds, camera.position);
  face(-11.4, 3.62, -11.4, 1.2);
  assert.ok(tick(0), 'clock in view');
  const hour = room.getObjectByName('ClockHour');
  const minute = room.getObjectByName('ClockMinute');
  const pendulum = room.getObjectByName('ClockPendulum');
  function angle(part) {
    const center = new Box3().setFromObject(part, true).getCenter(new Vector3()).sub(part.position);
    return Math.atan2(center.x, center.y) * 180 / Math.PI;
  }
  assert.ok(Math.abs(angle(hour) + 56) < 0.5);
  assert.ok(Math.abs(angle(minute) - 48) < 0.5);
  tick(0.3);
  const swing = () => new Box3().setFromObject(pendulum, true).getCenter(new Vector3()).x - pendulum.position.x;
  assert.ok(swing() > 0.02 && swing() < 0.04);
  tick(0.65);
  assert.ok(swing() < -0.02 && swing() > -0.04);
  for (const [x, z] of [[-11.4, 0.5], [-13.85, 4.12], [-8, 4.7], [-17.9, 8.1]]) {
    face(x, z, -11.4, 1.45);
    assert.ok(!tick(60), 'occluded at ' + [x, z]);
  }
  face(-11.4, 3.62, -11.4, 6);
  assert.ok(!tick(60), 'turned away');
  face(-11.4, 8, -11.4, 1.45);
  assert.ok(tick(359.05), 'visible through hall opening');
  assert.ok(Math.abs(angle(hour) + 53) < 0.5);
  assert.ok(Math.abs(angle(minute) - 84) < 0.5);

  assert.equal(face(-11.4, 3.62, -13.2, 3.62), 'Open bathroom');
  await walk.toggle();
  step();
  face(-13.85, 4.12, -11.4, 1.45);
  assert.ok(tick(0.1), 'visible through open bathroom door');
});

test('the bedrooms have separate controls and each pocket door works from inside its room', async () => {
  const { face, step, walk, enter } = fixture();
  await enter();
  for (const [name, x, z] of [['bedroom', -12.49, 0.2], ['guest room', -10.31, 0.2]]) {
    assert.equal(face(x, z, x, 1.2), 'Close ' + name);
    await walk.toggle();
    step();
    assert.ok(walk.blocked(x, 1.2));
    assert.equal(face(x, z, x, 1.2), 'Open ' + name);
    await walk.toggle();
    step();
    assert.ok(!walk.blocked(x, 1.2));
  }
});

for (const [near, far, pose] of [
  ['guest room', 'laundry', [-10.48, 0.51, -9.6, 2.005]],
  ['laundry', 'guest room', [-9.2, 2.4, -10.31, 1.2]],
]) {
  test('E and a center tap select the visible door from the ' + near, async () => {
    const { camera, face, walk, step, enter, room } = fixture();
    await enter();
    face(-10.48, 0.51, -10.31, 1.2);
    await walk.toggle();
    step();

    const ray = new Raycaster();
    function tapCenter() {
      room.updateMatrixWorld();
      ray.setFromCamera({ x: 0, y: 0 }, camera);
      const hit = ray.intersectObject(room).find((hit) => hit.object.isMesh);
      assert.ok(walk.tap(hit.object));
    }

    assert.equal(face(...pose), 'Open ' + near);
    await walk.toggle();
    walk.animate(0.425, camera.position, false);
    assert.equal(face(...pose), 'Close ' + near);
    tapCenter();
    walk.animate(0.1, camera.position, false);
    assert.equal(face(...pose), 'Open ' + near);
    step();
    tapCenter();
    step();
    assert.equal(face(...pose), 'Open ' + far);
    assert.ok(walk.blocked(pose[2], pose[3]));
    tapCenter();
    step();
    assert.equal(face(...pose), 'Close ' + far);
    assert.ok(!walk.blocked(pose[2], pose[3]));
  });
}

test('only the visible guest leaf is actionable when its opening center is offscreen', async () => {
  const { face, walk, step, enter } = fixture();
  await enter();
  face(-10.48, 0.51, -10.31, 1.2);
  await walk.toggle();
  step();
  assert.equal(face(-10.05, 0.8, -9.6, 2.005), 'Open guest room');
  assert.equal(face(-10.48, 0.51, -7.5, 2.005), null);
});

test('an interrupted swing refreshes the step-clear prompt once while the walker stands still', async () => {
  const { walk, enter, step, face, updates } = fixture();
  await enter();
  face(0, 8.4, 0, 6);
  await walk.toggle();
  step();
  assert.equal(face(0, 6.6, 0, 6), 'Open lab doors');
  await walk.toggle();
  const before = updates();
  assert.ok(step(false));
  for (let i = 0; i < 30; i++) step(false);
  assert.equal(updates(), before + 1);
  assert.equal(face(0, 6.6, 0, 6), 'Step clear of door');
  face(0, 8.4, 0, 6);
  assert.ok(step());
  assert.equal(face(0, 8.4, 0, 6), 'Close lab doors');
});

test('both porch leaves clear the oak saddle even at the hinges', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  for (const name of ['PorchWestDoor', 'PorchEastDoor']) {
    const leaf = house.getObjectByName(name);
    const { x, z } = leaf.position;
    const ray = new Raycaster(new Vector3(x, 0.1, z), new Vector3(0, -1, 0), 0, 0.12);
    const [saddle] = ray.intersectObject(walls);
    assert.ok(new Box3().setFromObject(leaf, true).min.y > saddle.point.y, name);
  }
});

test('the closed porch doors seal the meeting line from either side', () => {
  house.updateMatrixWorld();
  const leaves = ['PorchWestDoor', 'PorchEastDoor'].map((name) => house.getObjectByName(name));
  for (const side of [-1, 1]) {
    const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -side), 0, 0.4);
    for (const y of [0.12, 1.73, 2.98]) {
      ray.ray.origin.set(-9, y, 19.5 + side * 0.2);
      assert.ok(ray.intersectObjects(leaves).length, 'daylight at ' + y);
    }
  }
});

test('the porch beams bear against the roof on all three sides', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  for (const [x, z, dx, dz] of [[-10.5, 20.5, -1, 0], [-7.5, 20.5, 1, 0], [-9, 21, 0, 1]]) {
    const ray = new Raycaster(new Vector3(x, 3.42, z), new Vector3(dx, 0, dz), 0, 0.5);
    assert.ok(ray.intersectObject(walls).length, 'air under the roof at ' + [x, z]);
  }
  const ledger = new Raycaster(new Vector3(-9, 3.34, 19.85), new Vector3(0, 0, -1), 0, 0.2);
  assert.ok(ledger.intersectObject(walls).length, 'missing ledger over the doors');
});

test('the porch rail returns have full posts clear of the door casing', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  for (const side of [-1, 1]) {
    const ray = new Raycaster(new Vector3(), new Vector3(side, 0, 0), 0, 0.5);
    for (const z of [19.72, 19.83]) {
      ray.ray.origin.set(-9 + side * 1.5, 0.65, z);
      assert.ok(ray.intersectObject(walls).length, 'missing post at ' + [z, side]);
    }
  }
});

test('the porch steps descend to the island beyond the closed gate', () => {
  house.updateMatrixWorld();
  const walls = house.getObjectByName('Walls');
  const gate = new Raycaster(new Vector3(-9, 0.59, 21), new Vector3(0, 0, 1), 0, 0.5);
  assert.ok(gate.intersectObject(walls).length, 'missing gate at the walk limit');
  const fittings = house.getObjectByName('Fittings');
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1.5);
  let top = 0;
  const stones = Array.from({ length: 8 }, (_, i) => 23.04 + i * 0.46);
  for (const z of [21.7, 22.1, ...stones]) {
    ray.ray.origin.set(-9, 0.25, z);
    const [hit] = ray.intersectObject(fittings);
    assert.ok(hit && hit.point.y < top && top - hit.point.y < 0.2, 'missing step at ' + z);
    if (z === 21.7) assert.equal(hit.object.material.name, 'White oak');
    else assert.match(hit.object.material.name, /^(Slate|Granite)$/);
    top = hit.point.y;
  }
});

test('the porch doors swing into the gallery and wait for someone in their path', async () => {
  const { face, step, walk, room, enter } = fixture();
  await enter();
  assert.equal(face(-9.35, 18.96, -9, 19.5), 'Open porch doors');
  await walk.toggle();
  step();
  assert.equal(face(-9.35, 18.96, -9, 19.5), 'Step clear of door');
  face(-9, 18, -9, 19.5);
  assert.ok(step());
  room.updateMatrixWorld();
  for (const name of ['PorchWestDoor', 'PorchEastDoor']) {
    const leaf = room.getObjectByName(name);
    const box = new Box3().setFromObject(leaf, true);
    assert.ok(box.min.z < 18.84 && box.max.z < 19.53);
    assert.ok(walk.blocked(leaf.position.x, 19.05));
    assert.ok(!walk.blocked(leaf.position.x, 19.95));
  }
});

test('the porch can be closed and reopened from the lookout without walking through the rails', async () => {
  const { face, step, walk, enter } = fixture();
  await enter();
  face(-9, 18, -9, 19.5);
  await walk.toggle();
  step();
  assert.equal(face(-9, 20.6, -9, 19.5), 'Close porch doors');
  await walk.toggle();
  step();
  assert.ok(walk.blocked(-9, 19.5));
  assert.ok(walk.blocked(-9, 21.3));
  assert.ok(walk.blocked(-10.85, 20.6));
  assert.ok(walk.blocked(-7.1, 20.6));
  await walk.toggle();
  step();
  assert.ok(!walk.blocked(-9, 19.5));
});
