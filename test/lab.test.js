import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DoubleSide, Group, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { deckBounds } from '../src/bench/mounts.js';
import { addChandelierDetails } from '../src/chandelier.js';

const file = await readFile(new URL('../public/models/observatory.glb', import.meta.url));
const { scene } = await new GLTFLoader().parseAsync(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  '',
);
const shell = scene.getObjectByName('Architecture');

test('the chandelier arms and shades align with the seven globes above the table', () => {
  const fittings = new Group();
  const { glows } = shell.userData;
  addChandelierDetails(fittings, glows);
  fittings.updateMatrixWorld();
  let shades = 0;
  for (let i = 0; i < glows.length; i += 4) {
    const [x, y, z, radius] = glows.slice(i, i + 4);
    const start = new Vector3(x + 0.45 * radius, y + 1.3 * radius, z);
    const ray = new Raycaster(start, new Vector3(0, -1, 0), 0, 0.6 * radius);
    const shaded = ray.intersectObject(fittings).length > 0;
    const distance = Math.hypot(x, z);
    assert.equal(shaded, distance < 2, `lamp at ${x}, ${y}, ${z}`);
    if (!shaded) continue;
    shades++;
    if (distance > 0) {
      const aboveArm = new Vector3(0.75 * x, 4.1, 0.75 * z);
      const arm = new Raycaster(aboveArm, new Vector3(0, -1, 0), 0, 0.5);
      assert.ok(arm.intersectObject(fittings).length, `missing arm at ${x}, ${z}`);
    }
  }
  assert.equal(shades, 7);
});

test('only glass spans the opening of the mounted eyepiece and the three spares', () => {
  // Probe through each lens, including any coincident faces behind the first hit.
  for (const [x, y, z] of [
    [3.203, 1.521, -3.17],
    [3.987, 0.813, -3.021],
    [4.1, 0.847, -3],
    [4.213, 0.828, -2.979],
  ]) {
    const ray = new Raycaster(new Vector3(x, y + 0.02, z), new Vector3(0, -1, 0), 0, 0.04);
    const hits = ray.intersectObject(scene);
    assert.ok(hits.length && hits.every(hit => hit.object.name === 'Lens'), `eyepiece at ${x}, ${z}`);
  }
});

test('the chair and sofa cushions clear the frame and each other', () => {
  // A vertical ray should leave each solid before entering the next one.
  function layers(x, z, expected) {
    const ray = new Raycaster(new Vector3(x, 0.1, z), new Vector3(0, 1, 0), 0, 1.3);
    const hits = ray.intersectObject(scene);
    assert.deepEqual(
      hits.map(hit => [hit.object.name, Math.sign(hit.face.normal.y)]),
      expected.flatMap(name => [[name, -1], [name, 1]]),
      `layers at ${x}, ${z}`,
    );
  }

  const wood = 'Architecture', fabric = 'Furnishings';
  for (const [center, count] of [[-0.26, 1], [3.68, 3]]) {
    const half = count * 0.89 / 2;
    for (const side of [-1, 1]) {
      layers(4.97, center + side * (half + 0.075), [wood, fabric, wood, fabric]);
    }
    layers(4.84, center - half + 0.32, [wood, fabric, fabric]); // Throw pillow
    layers(5.22, center - 0.014, [wood, fabric, fabric]); // Back cushion
  }
});

test('sofa and armchair pillows clear each other, the cushions and the frame', () => {
  const upholstery = scene.getObjectByName('Furnishings').clone();
  upholstery.material = upholstery.material.clone();
  upholstery.material.side = DoubleSide;

  // Each ray must exit one cushion before entering another or reaching the wood.
  function check(origin, direction, count) {
    const ray = new Raycaster(new Vector3(...origin), new Vector3(...direction), 0, 1.4);
    const hits = ray.intersectObject(upholstery);
    assert.equal(hits.length, 2 * count, `cushions at ${origin}`);
    hits.forEach(({ face }, i) => {
      assert.equal(face.normal.dot(ray.ray.direction) < 0, i % 2 === 0, `overlap at ${origin}`);
    });
    assert.ok(hits.at(-1).distance <= ray.intersectObject(shell)[0].distance, `frame at ${origin}`);
  }

  // Cross both throws, then probe each end pillow toward the back, seat and arm.
  check([4.32, 0.814, 4.45], [1, 0, 0], 3);
  for (const [z, side] of [[4.68, 1], [2.62, -1], [-0.42, -1]]) {
    check([4.32, 0.814, z], [1, 0, 0], 2);
    check([4.92, 1.4, z], [0, -1, 0], 2);
    check([4.91, 0.69, z - side * 0.4], [0, 0, side], 1);
  }
});

const curtains = [
  [-2.92, -5.45, false],
  [4.9, -5.45, false],
  [5.46, 1.51, true],
  [5.46, -4.9, true],
];
const furnishings = scene.getObjectByName('Furnishings');

test('all four curtains gather inside their brass rings', () => {
  const brass = scene.getObjectByName('Brass');
  const cloth = furnishings.geometry.attributes.position;
  for (const [x, z] of curtains) {
    // Probe the middle of a flat inner facet, where the opening is narrowest.
    const angle = Math.PI / 36;
    const center = new Vector3(x, 1.46, z);
    const ray = new Raycaster(center, new Vector3(Math.cos(angle), 0, Math.sin(angle)), 0, 0.25);
    const opening = ray.intersectObject(brass)[0].distance;
    for (const height of [1.436, 1.484]) {
      let extent = 0;
      for (let i = 0; i < cloth.count; i++) {
        if (Math.abs(cloth.getY(i) - height) > 1e-5) continue;
        const r = Math.hypot(cloth.getX(i) - x, cloth.getZ(i) - z);
        if (r < 0.3) extent = Math.max(extent, r);
      }
      assert.ok(extent > 0 && extent < opening, `curtain at ${x}, ${height}, ${z}`);
    }
  }
});

test('the smooth pleats span the rod and stay gathered below the tieback', () => {
  const normal = i => new Vector3().fromBufferAttribute(furnishings.geometry.attributes.normal, i);
  for (const [x, z, side] of curtains) {
    const direction = side ? new Vector3(1, 0, 0) : new Vector3(0, 0, -1);
    const pleat = (height, offset) => {
      const eye = new Vector3(x, height, z).addScaledVector(direction, -0.2);
      if (side) eye.z += offset;
      else eye.x += offset;
      return new Raycaster(eye, direction, 0, 0.4).intersectObject(furnishings)[0];
    };
    for (const offset of [-0.48, 0, 0.48]) {
      const hit = pleat(4.07, offset);
      assert.ok(hit, `missing pleat at rod ${x}, ${z}`);
      const { a, b, c } = hit.face;
      assert.ok(normal(a).distanceTo(normal(b)) + normal(a).distanceTo(normal(c)) > 0.001);
    }
    for (const height of [0.15, 0.8]) {
      assert.ok(pleat(height, 0), `missing cloth below ring at ${x}, ${z}`);
      assert.ok(!pleat(height, -0.3) && !pleat(height, 0.3), `wide flare at ${x}, ${z}`);
    }
  }
});

test('the full-length curtain lies flat between the desk and window sill', () => {
  const depth = (x, height) => {
    const ray = new Raycaster(new Vector3(x, height, -5.3), new Vector3(0, 0, -1), 0, 0.3);
    return ray.intersectObjects([shell, furnishings]).map(hit => hit.distance);
  };
  const [hem] = depth(-2.92, 0.1);
  for (const x of [-2.97, -2.86, -2.82]) {
    const [desk, cloth] = depth(x, 0.88);
    const [panel, sill] = depth(x, 0.61);
    assert.ok(desk < cloth && panel < sill);
    assert.ok(Math.abs(cloth - hem) < 1e-5 && Math.abs(panel - hem) < 1e-5);
  }
});

test('each library cupboard has two vertical brass pulls beside the center seam', () => {
  const brass = scene.getObjectByName('Brass');
  for (let bay = 0; bay < 5; bay++) {
    const seam = 2.68 - bay * 1.5;
    for (const side of [-1, 1]) {
      // Probe near both ends of the grip, clear of the mounting posts.
      for (const height of [0.6, 0.75]) {
        const origin = new Vector3(-4.9, height, seam + side * 0.049);
        const ray = new Raycaster(origin, new Vector3(-1, 0, 0), 0, 0.13);
        assert.ok(ray.intersectObject(brass).length, `missing pull at ${origin.toArray()}`);
      }
    }
  }
});

test('the armillary cabinet has two paneled doors flanking three drawers', () => {
  const brass = scene.getObjectByName('Brass');
  function front(object, x, height) {
    const ray = new Raycaster(new Vector3(x, height, 4.7), new Vector3(0, 0, 1), 0, 0.35);
    return ray.intersectObject(object)[0]?.point.z;
  }
  for (const side of [-1, 1]) {
    // The raised panel should sit just ahead of the frame across the door.
    const door = 3.4 + side * 0.586;
    const frame = front(shell, door, 0.83);
    for (const offset of [-0.18, 0, 0.18]) {
      const relief = frame - front(shell, door + offset, 0.47);
      assert.ok(relief > 0 && relief < 0.02);
    }
    for (const height of [0.58, 0.73]) assert.ok(front(brass, 3.4 + side * 0.341, height));
    for (const height of [0.199, 0.47, 0.741]) assert.ok(front(brass, 3.4 + side * 0.075, height));
  }
});

test('stacked books show their spines toward the room and pages on the opposite edge', () => {
  // Cast through each book at mid-height, clear of its top and bottom covers.
  function stack(x, z, base, count) {
    for (let i = 0; i < count; i++) {
      const center = new Vector3(x, base + 0.029 + i * 0.057, z);
      function edge(side) {
        const out = new Vector3(side, 0, 0);
        const origin = center.clone().addScaledVector(out, 0.2);
        const ray = new Raycaster(origin, out.negate(), 0, 0.2);
        return ray.intersectObject(scene)[0]?.object.name;
      }
      const location = `book ${i + 1} at ${x}, ${z}`;
      assert.ok(['Furnishings', 'Graphite'].includes(edge(1)), location);
      assert.equal(edge(-1), 'Vellum', location);
    }
  }

  for (const z of [2.68, -3.32]) stack(-5.28, z, 1.025, 4);
  for (const [z, base] of [[2.41, 2.978], [0.91, 2.388], [-0.59, 1.798], [-3.59, 2.978]]) {
    stack(-5.48, z, base, 5);
  }
});

test('the camera, Go board, vase and radio rest on the furniture', () => {
  for (const [name, x, z, surface, minHeight] of [
    ['camera', -4.015, -4.79, 'Architecture', 0.14],
    ['Go board foot', 3.887, 3.712, 'Teak', 0.06],
    ['poppies in vase', 4.804, -1.641, 'Teak', 0.5],
    ['radio foot', 2.618, 5.452, 'Architecture', 0.25],
  ]) {
    const down = new Raycaster(new Vector3(x, 2, z), new Vector3(0, -1, 0));
    const [table] = down.intersectObject(scene.getObjectByName(surface));
    const [top] = down.intersectObject(scene);
    assert.ok(top.point.y - table.point.y > minHeight, name);

    const up = new Raycaster(new Vector3(x, table.point.y - 0.01, z), new Vector3(0, 1, 0));
    const base = up.intersectObject(scene).find(hit => hit.face.normal.y < 0);
    assert.ok(base && Math.abs(base.point.y - table.point.y) < 1e-5, name);
  }
});

test('the mug rests on its bronze coaster on the coffee table', () => {
  const ray = new Raycaster(new Vector3(3.51, 1, 3.928), new Vector3(0, -1, 0), 0, 0.45);
  const hits = ray.intersectObject(scene);
  const cupBase = hits.find(hit => hit.object.name === 'Furnishings' && hit.face.normal.y < 0);
  const [coasterTop, coasterBase] = hits.filter(hit => hit.object.name === 'Bronze');
  const table = hits.find(hit => hit.object.name === 'Teak');
  assert.ok(cupBase && coasterTop && Math.abs(cupBase.point.y - coasterTop.point.y) < 1e-5);
  assert.ok(coasterBase && table && Math.abs(coasterBase.point.y - table.point.y) < 0.0011);
});

test('the mug is about 70% full, so its inner wall shows above the coffee', () => {
  const down = (x) => new Raycaster(new Vector3(x, 1, 3.928), new Vector3(0, -1, 0), 0, 0.45).intersectObject(scene);
  const center = down(3.51);
  const coffee = center[0];
  const base = center.find(hit => hit.object.name === 'Furnishings' && hit.face.normal.y < 0).point.y;
  const rim = down(3.51 + 0.073).find(hit => hit.object.name === 'Furnishings').point.y;
  const fill = (coffee.point.y - base) / (rim - base);
  assert.equal(coffee.object.name, 'Walnut');
  assert.ok(rim - base > 0.15);
  assert.ok(fill > 0.6 && fill < 0.8, `fill ${fill}`);
  assert.ok(rim - coffee.point.y > 0.03);
  assert.equal(down(3.55)[0].object.name, 'Walnut', 'the handle stays outside the cup');
});

test('the steam rises from the coffee surface', () => {
  const [x, y, z, r] = shell.userData.steam;
  const [coffee] = new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0)).intersectObject(scene);
  assert.equal(coffee.object.name, 'Walnut');
  assert.ok(Math.abs(coffee.point.y - y) < 0.002);
  assert.ok(r > 0.05 && r < 0.07);
});

function doorDepth(x, height) {
  const ray = new Raycaster(new Vector3(x, height, 5), new Vector3(0, 0, 1));
  return ray.intersectObject(shell)[0].point.z;
}

test('both doors sit behind the plaster with only shallow trim around the opening', () => {
  const wall = doorDepth(0, 3.7);
  for (const side of [-1, 1]) {
    const trim = wall - doorDepth(side * 1.31, 1.7);
    assert.ok(trim > 0 && trim < 0.05);
    // The lower panel must also clear the baseboard and wall paneling.
    for (const height of [0.1, 0.58, 1.98]) assert.ok(doorDepth(side * 0.61, height) > wall);
  }
});

test('door pulls seat on the flat wood and leave space behind each grip', () => {
  const outward = new Vector3(0, 0, -1);
  for (const x of [-0.075, 0.075]) {
    const face = doorDepth(x, 1.31);
    // Look out from inside the wood at the two edges of each mounting plate.
    for (const height of [1.13, 1.49]) {
      for (const offset of [-0.043, 0.043]) {
        assert.ok(Math.abs(doorDepth(x + offset, height) - face) < 1e-5);
        const ray = new Raycaster(new Vector3(x + offset, height, face + 0.01), outward);
        const back = ray.intersectObject(scene.getObjectByName('Bronze'))[0];
        assert.ok(back && Math.abs(back.point.z - face) < 1e-5);
      }
    }
    const gap = new Raycaster(new Vector3(x, 1.31, face), outward, 0, 0.1);
    assert.ok(gap.intersectObject(scene.getObjectByName('Brass'))[0]?.distance > 0.05);
  }
});

test('the wall trim has a single exposed surface along the paneling and at corners', () => {
  // Probe just the trim, stopping before the plaster behind it.
  const probe = (origin, direction) => {
    const ray = new Raycaster(new Vector3(...origin), new Vector3(...direction), 0, 0.15);
    assert.equal(ray.intersectObject(shell).length, 1, `trim at ${origin}`);
  };
  for (const height of [0.1, 0.86]) {
    probe([-4, height, 5.7], [0, 0, 1]);
    for (const side of [-1, 1]) probe([side * 5.7, height, 4], [side, 0, 0]);
  }
  for (const side of [-1, 1]) probe([side * 5.83, 1, 5.85], [0, -1, 0]);
  // Follow the ceiling trim above the California map from the corner to the window post.
  for (const x of [-5.78, -4.41, -3.08]) probe([x, 4.16, -5.7], [0, 0, -1]);
});

test('both ends of the optical table have bronze and brass rails and brass studs', () => {
  const [left, back, right, front] = shell.userData.table;
  for (const x of [left, right]) {
    const inward = new Vector3(-Math.sign(x), 0, 0);
    function finish(height, z) {
      const origin = new Vector3(x, height, z).addScaledVector(inward, -0.05);
      return new Raycaster(origin, inward, 0, 0.06).intersectObject(scene)[0]?.object.name;
    }
    const center = (back + front) / 2;
    for (const z of [back + 0.01, center, front - 0.01]) {
      assert.equal(finish(0.758, z), 'Bronze');
      assert.equal(finish(0.916, z), 'Brass');
    }
    for (let i = 0; i < 8; i++) {
      assert.equal(finish(0.84, center + (i - 3.5) * 0.32), 'Brass');
    }
    assert.equal(finish(0.84, center), 'Architecture');
  }
});

test('the Blender export supplies both texture layers, lit furnishings and live display surfaces', () => {
  for (const obj of [shell, scene.getObjectByName('Readout'), scene.getObjectByName('Fringes')]) {
    assert.equal(obj.geometry.attributes.uv.itemSize, 2);
  }
  assert.equal(shell.geometry.attributes.uv1.itemSize, 2);
  assert.ok(scene.getObjectByName('Furnishings').geometry.attributes.color);
  const { glows } = shell.userData;
  assert.ok(glows.length && glows.length % 4 === 0 && glows.every(Number.isFinite));
});

test('the walkable table and its collision box match the editor footprint', () => {
  const { table, obstacles } = shell.userData;
  const { x, y, center } = deckBounds;
  const scale = 4 / 1000; // Four room meters per meter of hardware.
  // The editor's positive Y points down the room's negative Z axis.
  const edges = [center - x, -center - y, center + x, y - center];
  assert.equal(table.length, 4);
  edges.forEach((edge, i) => assert.ok(Math.abs(table[i] - edge * scale) < 1e-6));
  assert.ok(obstacles.some((_, i) => i % 4 === 0 && table.every((v, j) => obstacles[i + j] === v)));
});
