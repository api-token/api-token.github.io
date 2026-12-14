import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Vector3 } from 'three';
import { makePart } from '../src/bench/layout.js';
import { inserts, kit, opticalLayout } from '../src/bench/mounts.js';
import { createBoard, scale, tableHeight } from '../src/bench/model.js';
import { readBenchModel } from '../src/bench/models.js';
import { opticalReference } from '../src/bench/opticalHeads.js';

function part(type, overrides = {}) {
  return makePart(1, type, 0, 0, { cad: kit('LMR1/M'), ...overrides });
}

// Aim along the traced normal at an offset from the optical axis.
function fromFront(p, offset = 0) {
  const [{ x, y, height, angle }] = opticalLayout([p]);
  const a = (angle * Math.PI) / 180;
  const normal = new Vector3(Math.cos(a), 0, -Math.sin(a));
  const origin = new Vector3(x * scale, tableHeight + (height + offset) * scale, -y * scale);
  return new Raycaster(origin.addScaledVector(normal, 1), normal.negate());
}

test('every role adds identifiable, pickable geometry and None restores the same mount', async (t) => {
  const cell = await readBenchModel('LMR1/M');
  t.after(() => cell.geometry.dispose());
  const board = createBoard(new Group(), new Map([['LMR1/M', cell]]));
  const empty = part('hardware');
  board.update([empty], []);
  const bare = board.bounds(1, 2);
  const throughCenter = fromFront(part('lens'));
  assert.equal(board.pick(throughCenter), undefined);
  const signatures = new Set();
  for (const type of inserts) {
    const p = part(type);
    const before = structuredClone(p);
    board.update([p], []);
    assert.ok(opticalReference(p), type);
    assert.deepEqual(p, before);
    assert.deepEqual(
      board.pick(fromFront(p, type === 'iris' ? 10.5 : 0)),
      { id: 1, index: 2 },
      type,
    );
    const meshes = board.group.children.find((m) => m.userData.part === 1).children;
    signatures.add(JSON.stringify(meshes.map((m) => [m.geometry.id, m.material.id])));
    const finishes = meshes.map((m) => m.material);
    board.focus(1, 2);
    board.focus();
    meshes.forEach((m, i) => assert.equal(m.material, finishes[i]));
  }
  assert.equal(signatures.size, inserts.length);
  board.update([empty], []);
  assert.deepEqual(board.bounds(1, 2), bare);
  assert.equal(board.pick(throughCenter), undefined);
});

test('the lever and iris blades track the opening, including on a rotated smaller mount', () => {
  const board = createBoard(new Group(), new Map());
  const iris = part('iris', { cad: { ...kit('LMR05/M'), yaw: 17 }, angle: 45, opening: 8 });
  board.update([iris], []);
  const open = board.bounds(1, 2);
  assert.equal(board.pick(fromFront(iris, 3.9)), undefined);
  assert.equal(board.pick(fromFront(iris, 4.1)).index, 2);
  iris.opening = 0;
  board.update([iris], []);
  assert.equal(board.pick(fromFront(iris, 0.01)).index, 2);
  assert.notDeepEqual(board.bounds(1, 2), open);
});

test('optical surfaces follow sign and axis edits before the mechanical model loads', () => {
  const board = createBoard(new Group(), new Map());
  const lens = part('lens');
  const distance = (r) => fromFront(lens, r).intersectObject(board.group)[0].distance;
  board.update([lens], []);
  assert.ok(distance(0.5) < distance(10));
  lens.focal *= -1;
  board.update([lens], []);
  assert.ok(distance(0.5) > distance(10));

  for (const type of ['quarter', 'half', 'polarizer']) {
    const p = part(type, { axis: 0 });
    const marks = () =>
      board.group.children
        .find((m) => m.userData.part === 1)
        .children.filter((m) => m.material.isMeshBasicMaterial);
    board.update([p], []);
    assert.equal(marks().length, 2);
    assert.ok(marks().every((m) => Math.abs(m.position.z) > 12));
    p.axis = 90;
    board.update([p], []);
    assert.ok(marks().every((m) => Math.abs(m.position.z) < 1e-6));
  }
});

test('a detector on a turning stage faces the incoming ray and stays selectable as the top component', () => {
  const p = part('detector', {
    cad: {
      codes: ['DTS25/M', 'RP01/M', ...kit('LMR1/M').codes],
      travel: [{ z: 5 }, { yaw: 90 }, null, null, null],
      yaw: -15,
    },
    angle: 90,
  });
  const board = createBoard(new Group(), new Map());
  board.update([p], []);
  const ray = fromFront(p);
  assert.deepEqual(board.pick(ray), { id: 1, index: 4 });
  const [sensor] = ray.intersectObject(board.group);
  assert.ok(Math.abs(sensor.distance - 1) < 0.1 * scale);
});
