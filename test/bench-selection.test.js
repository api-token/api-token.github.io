import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Vector3 } from 'three';
import { createBoard, scale, tableHeight } from '../src/bench/model.js';
import { readBenchModel } from '../src/bench/models.js';

async function setup(t, codes) {
  const models = new Map();
  for (const code of new Set(codes)) {
    const model = await readBenchModel(code);
    models.set(code, model);
    t.after(() => model.geometry.dispose());
  }
  const board = createBoard(new Group(), models);
  const part = { id: 1, cad: { codes }, x: 0, y: 0, angle: 0 };
  return { board, part };
}

const fromFront = (x, height) =>
  new Raycaster(new Vector3(x * scale, tableHeight + height * scale, 1), new Vector3(0, 0, -1));

test('picking a stack returns the visible component and excludes a whole assembly during placement', async (t) => {
  const { board, part } = await setup(t, ['PH40/M', 'TR30/M', 'LMR1/M']);
  part.cad.depth = 13;
  board.update([part, { ...part, id: 2, y: 100 }], []);
  for (const [index, height] of [15, 48, 79].entries()) {
    const ray = fromFront(0, height);
    const handle = index === 1 ? { adjuster: 'depth' } : {};
    assert.deepEqual(board.pick(ray), { id: 1, index, ...handle });
    assert.deepEqual(board.pick(ray, 1), { id: 2, index, ...handle });
  }
  assert.equal(board.pick(fromFront(100, 48)), undefined);
});

test('identical posts on separate branches have distinct picks even while the base loads', async (t) => {
  const { board, part } = await setup(t, ['TR30/M', 'TR30/M']);
  part.cad.codes.unshift('MB1015/M');
  part.cad.parents = [0, 0];
  part.cad.ports = [0, 23];
  board.update([part], []);
  assert.deepEqual(board.pick(fromFront(-62.5, 30)), { id: 1, index: 1 });
  assert.deepEqual(board.pick(fromFront(62.5, 30)), { id: 1, index: 2 });
});

test('a stage highlights and frames both pieces without changing another component or assembly', async (t) => {
  const { board, part } = await setup(t, ['DTS25/M', 'RP01/M']);
  board.update([part, { ...part, id: 2, x: 150 }], []);
  const meshes = board.group.children
    .filter((child) => child.userData.part)
    .flatMap((g) => g.children);
  const finishes = meshes.map((mesh) => mesh.material);
  const changed = () => meshes.flatMap((mesh, i) => (mesh.material === finishes[i] ? [] : [i]));
  board.focus(1, 0);
  assert.deepEqual(changed(), [0, 1, 2]);
  const box = board.bounds(1, 0);
  assert.ok(box.max.y <= board.bounds(1, 1).min.y + 1e-6);
  assert.ok(Math.abs(box.min.y - tableHeight) < 1e-6);
  board.focus(1, 1);
  assert.deepEqual(changed(), [3, 4]);
  board.focus();
  assert.deepEqual(changed(), []);
});
