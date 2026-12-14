import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { makePart, validLayout } from '../src/bench/layout.js';
import { createBoard, scale, tableHeight } from '../src/bench/model.js';
import { attach, detachTop, kit, mounts, opticalLayout, stack } from '../src/bench/mounts.js';
import { readBenchModel } from '../src/bench/models.js';
import { motions } from '../src/bench/travel.js';

const hardware = (codes) => makePart(1, 'hardware', 0, 0, { cad: { codes } });
const lens = () => makePart(2, 'lens', 0, 0, { cad: kit('LMR1/M') });
const rig = () => attach(attach(hardware(['DTS25/M']), hardware(['RP01/M'])), lens());
const moved = (p, travel) => ({ ...p, cad: { ...p.cad, travel } });

test('every adjustable stage and mirror mount has a finite range', () => {
  for (const [code, part] of Object.entries(mounts)) {
    for (const { axis, min, max } of motions(code)) {
      assert.equal(part.kind, ['tip', 'tilt'].includes(axis) ? 'mount' : 'stage', code);
      assert.ok(['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'tip', 'tilt'].includes(axis), code);
      assert.ok(Number.isFinite(min) && Number.isFinite(max) && min < max, code);
    }
  }
  assert.deepEqual(
    motions('PT1/M-Z8').map((m) => m.axis),
    ['z'],
  );
  assert.deepEqual(
    motions('XYR1').map((m) => m.axis),
    ['x', 'z', 'yaw'],
  );
  assert.deepEqual(motions('MS103/M'), []);
});

test('a translation stage carries everything above it and the optic it holds', () => {
  const p = rig();
  const before = opticalLayout([p])[0];
  const after = opticalLayout([moved(p, [{ z: 5 }, null, null, null, null])])[0];
  assert.equal(after.x, before.x);
  assert.equal(after.y, before.y - 5);
  assert.equal(after.height, before.height);
  const base = stack(moved(p, [{ z: 5 }, null, null, null, null]).cad).items[0];
  assert.deepEqual([base.x, base.y, base.z], [0, 0, 0]);
});

test('a rotation stage turns the parts above it about its center', () => {
  const p = rig();
  const items = stack(moved(p, [null, { yaw: 90 }, null, null, null]).cad).items;
  assert.equal(items[1].angle, 0);
  assert.ok(items.slice(2).every((item) => item.angle === 90));
  assert.equal(opticalLayout([moved(p, [null, { yaw: 90 }, null, null, null])])[0].angle, 90);
});

test('stage travel follows the base rotation on the board', () => {
  const p = { ...rig(), angle: 90 };
  const optic = opticalLayout([moved(p, [{ z: 5 }, null, null, null, null])])[0];
  const start = opticalLayout([p])[0];
  assert.ok(Math.abs(optic.x - start.x - 5) < 1e-9);
  assert.ok(Math.abs(optic.y - start.y) < 1e-9);
});

test('saved travel is limited to the axes and range of each stage', () => {
  const p = rig();
  assert.ok(validLayout([moved(p, [{ z: 12.5 }, { yaw: -180 }, null, null, null])]));
  assert.equal(validLayout([moved(p, [{ z: 12.6 }, null, null, null, null])]), false);
  assert.equal(validLayout([moved(p, [{ x: 1 }, null, null, null, null])]), false);
  assert.equal(validLayout([moved(p, [null, null, { z: 1 }, null, null])]), false);
  assert.equal(validLayout([moved(p, [{ z: 1 }, null])]), false);
  assert.equal(validLayout([moved(p, [null, null, null, null, null])]), false);
});

test('attaching and detaching parts keeps the carriage positions', () => {
  const stage = moved(hardware(['DTS25/M']), [{ z: -3 }]);
  const stacked = attach(stage, hardware(['RP01/M']));
  assert.deepEqual(stacked.cad.travel, [{ z: -3 }, null]);
  const top = attach(hardware(['PH40/M']), hardware(['TR30/M']));
  const upper = attach(moved(hardware(['RP01/M']), [{ yaw: 30 }]), top);
  assert.deepEqual(attach(stage, upper).cad.travel, [{ z: -3 }, { yaw: 30 }, null, null]);
  assert.deepEqual(detachTop(stacked.cad), { codes: ['DTS25/M'], travel: [{ z: -3 }] });
  assert.deepEqual(detachTop(moved(stacked, [null, { yaw: 5 }]).cad), { codes: ['DTS25/M'] });
});

function stageMeshes(board, part) {
  board.update([part], []);
  const assembly = board.group.children.find((g) => g.userData.part === part.id);
  return new Map(assembly.children.map((mesh) => [mesh.geometry, mesh]));
}

test('each moving plate travels independently of the base on every modeled axis', async () => {
  const models = new Map();
  const board = createBoard(new Group(), models);
  for (const code of Object.keys(mounts)) {
    const axes = motions(code);
    if (!axes.length) continue;
    const model = await readBenchModel(code);
    models.set(code, model);
    const { stage, geometry } = model;
    assert.ok(stage, code);
    const part = hardware([code]);
    const start = stageMeshes(board, part);
    for (const { axis, max } of axes) {
      const end = stageMeshes(board, moved(part, [{ [axis]: max }]));
      const stationary = (piece) => start.get(piece).matrix.equals(end.get(piece).matrix);
      assert.ok(stationary(stage.fixed), code + ' ' + axis);
      assert.ok(!stationary(stage.carriage), code + ' ' + axis);
    }
    const pieces = [stage.fixed, stage.carriage, ...stage.adjusters.map((a) => a.geometry)];
    let vertices = 0,
      disposed = 0;
    for (const piece of pieces) {
      assert.ok(piece.attributes.position.count > 0, code);
      vertices += piece.attributes.position.count;
      piece.addEventListener('dispose', () => disposed++);
    }
    assert.equal(vertices, geometry.attributes.position.count, code);
    geometry.dispose();
    assert.equal(disposed, pieces.length, code);
    models.delete(code);
  }
  const post = await readBenchModel('TR30/M');
  assert.equal(post.stage, undefined);
  post.geometry.dispose();
});

test('the illustrated drive knobs turn on their spindle and remain pickable at both limits', async () => {
  for (const code of ['MS1', 'MS1/M', 'DTS25', 'DTS25/M', 'DTS50', 'DTS50/M']) {
    const model = await readBenchModel(code);
    const { fixed, carriage, adjusters } = model.stage;
    assert.deepEqual(adjusters.map((a) => a.axis), ['z'], code);
    const board = createBoard(new Group(), new Map([[code, model]]));
    const part = hardware([code]);
    const [{ min, max }] = motions(code);
    const y = code.startsWith('MS') ? 6 : 8;
    const ray = new Raycaster(new Vector3(0, tableHeight + y * scale, 1), new Vector3(0, 0, -1));
    for (const z of [0, min, max]) {
      const meshes = stageMeshes(board, z ? moved(part, [{ z }]) : part);
      const knob = meshes.get(adjusters[0].geometry);
      const center = new Vector3(0, y, 0).applyMatrix4(knob.matrix);
      assert.ok(center.distanceTo(new Vector3(0, y, z)) < 1e-6, code);
      assert.equal(knob.quaternion.z !== 0, z !== 0, code);
      assert.equal(meshes.get(fixed).position.z, 0, code);
      assert.equal(meshes.get(carriage).position.z, z, code);
      assert.equal(ray.intersectObject(knob.parent)[0]?.object, knob, code);
      assert.deepEqual(board.pick(ray), { id: part.id, index: 0, adjuster: 'z' }, code);
    }
    model.geometry.dispose();
  }
});
