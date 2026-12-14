import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { deckBounds } from '../src/bench/mounts.js';

const file = await readFile(new URL('../public/models/observatory.glb', import.meta.url));
const { scene } = await new GLTFLoader().parseAsync(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  '',
);
const shell = scene.getObjectByName('Architecture');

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

test('stacked books show their spines toward the room and pages on the opposite edge', () => {
  // Cast through each book at mid-height, clear of its top and bottom covers.
  function stack(x, z, base, count, dx, dz) {
    for (let i = 0; i < count; i++) {
      const center = new Vector3(x, base + 0.029 + i * 0.057, z);
      function edge(side) {
        const out = new Vector3(dx * side, 0, dz * side);
        const origin = center.clone().addScaledVector(out, 0.2);
        const ray = new Raycaster(origin, out.negate(), 0, 0.2);
        return ray.intersectObject(scene)[0]?.object.name;
      }
      const location = `book ${i + 1} at ${x}, ${z}`;
      assert.ok(['Furnishings', 'Graphite'].includes(edge(1)), location);
      assert.equal(edge(-1), 'Vellum', location);
    }
  }

  for (const z of [2.68, -3.32]) stack(-5.28, z, 1.025, 4, 1, 0);
  for (const [z, base] of [[2.41, 2.978], [0.91, 2.388], [-0.59, 1.798], [-3.59, 2.978]]) {
    stack(-5.48, z, base, 5, 1, 0);
  }
  stack(-4.02, -4.83, 0.925, 3, 0, 1);
  stack(3.736, 3.635, 0.58, 2, -1, 0);
  stack(4.756, -1.635, 0.58, 2, -1, 0);
  stack(2.76, 5.406, 0.981, 5, 0, -1);
});

test('both doors sit behind the plaster with only shallow trim around the opening', () => {
  const depth = (x, height) => {
    const ray = new Raycaster(new Vector3(x, height, 5), new Vector3(0, 0, 1));
    return ray.intersectObject(shell)[0].point.z;
  };
  const wall = depth(0, 3.7);
  for (const side of [-1, 1]) {
    const trim = wall - depth(side * 1.31, 1.7);
    assert.ok(trim > 0 && trim < 0.05);
    // The lower panel must also clear the baseboard and wall paneling.
    for (const height of [0.1, 0.58, 1.98]) assert.ok(depth(side * 0.61, height) > wall);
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
