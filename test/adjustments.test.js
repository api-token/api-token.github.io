import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group } from 'three';
import { adjustments, dragValue, rotationControl } from '../src/bench/adjustments.js';
import { makePart, restoreBoard, validLayout } from '../src/bench/layout.js';
import { createBoard } from '../src/bench/model.js';
import { prepareBenchModel } from '../src/bench/models.js';
import { attach, kit, mounts, opticalLayout, stack } from '../src/bench/mounts.js';
import { motions } from '../src/bench/travel.js';

const hardware = (code) => makePart(1, 'hardware', 0, 0, { cad: { codes: [code] } });
const assemble = (...codes) => codes.map(hardware).reduce((a, b) => attach(a, b));

function drag(p, index, key, pixels) {
  const handle = adjustments(p, index).find((a) => a.key === key);
  assert.ok(handle, p.cad.codes[index] + ' ' + key);
  const next = { ...p, ...handle.change(dragValue(handle, pixels)) };
  assert.ok(validLayout([next]), p.cad.codes[index] + ' ' + key);
  return next;
}

test('each stage and bare mount axis reaches both limits and preserves its siblings on reload', () => {
  for (const code of Object.keys(mounts)) {
    let p = hardware(code);
    for (const { axis, min, max } of motions(code)) {
      const low = drag(p, 0, axis, -1000);
      assert.equal(low.cad.travel?.[0]?.[axis] ?? 0, min, code);
      const high = drag(low, 0, axis, 1000);
      assert.deepEqual(high.cad.travel[0], { ...p.cad.travel?.[0], [axis]: max }, code);
      assert.deepEqual(restoreBoard([high]), [high], code);
      p = high;
    }
  }
});

test('stage, joint, post, mount and mirror adjustments compose without moving the base', () => {
  const stage = assemble('DTS25/M', 'RP01/M');
  const mirror = makePart(2, 'mirror', 0, 0, { angle: 0, cad: kit('LMR1/M') });
  let p = attach(stage, mirror);
  const start = opticalLayout([p])[0];
  for (const [index, key] of [
    [0, 'z'],
    [1, 'joint'],
    [1, 'yaw'],
    [3, 'depth'],
    [4, 'mount'],
    [4, 'tip'],
    [4, 'tilt'],
  ])
    p = drag(p, index, key, 40);
  assert.deepEqual([p.x, p.y, p.angle], [0, 0, 0]);
  assert.deepEqual(p.cad.travel, [{ z: 4.17 }, { yaw: 60 }, null, null, null]);
  assert.equal(p.cad.turns[0], 90);
  assert.equal(p.cad.yaw, 60);
  assert.equal(p.tip, 0.4);
  assert.equal(p.tilt, 0.4);
  const [end] = opticalLayout([p]);
  assert.ok(end.height > start.height);
  assert.equal(end.angle, 210);
  assert.deepEqual(restoreBoard([p]), [p]);
});

test('rotating the selected upper translation stage gives independent XY travel', () => {
  let p = assemble('DTS25/M', 'DTS25/M');
  const control = rotationControl(p, 1);
  p = { ...p, ...control.change(control.value + control.step) };
  assert.equal(p.angle, 0);
  assert.equal(stack(p.cad).top.angle, 90);

  p = drag(p, 0, 'z', 48);
  p = drag(p, 1, 'z', 96);
  const { top } = stack(p.cad);
  assert.deepEqual([top.x, top.y, top.z], [0, 20, 5]);
  assert.ok(Math.abs(top.carriage.x - 10) < 1e-9);
  assert.ok(Math.abs(top.carriage.z - 5) < 1e-9);
  assert.deepEqual(restoreBoard(JSON.parse(JSON.stringify([p]))), [p]);
});

test('rotation stays on the base for a single slide or a joint without quarter turns', () => {
  for (const p of [hardware('DTS25/M'), assemble('PT101/M', 'PT1/M')]) {
    const control = rotationControl(p, p.cad.codes.length - 1);
    const next = { ...p, ...control.change(control.value + control.step) };
    assert.equal(next.angle, 90);
    assert.deepEqual(next.cad, p.cad);
    assert.ok(validLayout([next]));
  }
});

function turn(p, index, direction = 1) {
  const control = rotationControl(p, index);
  return { ...p, ...control.change(control.value + direction * control.step) };
}

const mirrorKit = () => makePart(2, 'mirror', 0, 0, { angle: 0, cad: kit('KM100') });
const facing = (p) => opticalLayout([p])[0].angle;
const reload = (p) => restoreBoard(JSON.parse(JSON.stringify([p])))[0];

test('a mirror on an XY stage turns in 45 degree steps and still rides both carriages', () => {
  const xy = turn(assemble('DTS25/M', 'DTS25/M'), 1);
  let p = attach(xy, mirrorKit());
  const mirror = p.cad.codes.length - 1;
  const start = facing(p);
  p = turn(p, mirror);
  assert.equal(facing(p), start + 45);
  p = turn(p, mirror);
  assert.equal(facing(p), start + 90);
  assert.equal(p.angle, xy.angle);
  assert.equal(stack(p.cad).items[1].angle, 90);
  assert.ok(validLayout([p]));
  assert.deepEqual(reload(p), p);

  const before = opticalLayout([p])[0];
  p = drag(drag(p, 0, 'z', 48), 1, 'z', 96);
  const after = opticalLayout([p])[0];
  assert.ok(after.x !== before.x && after.y !== before.y);
  assert.equal(after.angle, before.angle);
});

test('a mirror on the board turns its base in 45 degree steps', () => {
  let p = mirrorKit();
  const start = facing(p);
  p = turn(p, p.cad.codes.length - 1);
  assert.equal(p.angle, 45);
  assert.equal(facing(p), start + 45);
  assert.deepEqual(reload(p), p);
});

test('dragging rail carriers, cage plates and slip-fit tubes moves their own joint', () => {
  for (const codes of [
    ['RLA150/M', 'RC2/M'],
    ['TR30/M', 'CP02/M', 'ER2-P4', 'CP33/M'],
    ['TR30/M', 'SM1RC/M', 'SM1L10'],
  ]) {
    const p = assemble(...codes);
    const { top } = stack(p.cad);
    const moved = drag(
      p,
      top.index,
      'depth',
      top.insertion.depth === top.insertion.minimum ? 40 : -40,
    );
    assert.notEqual(stack(moved.cad).top.x, top.x);
    assert.deepEqual(restoreBoard([moved]), [moved]);
  }
});

test('a rigid STEP preview retains its geometry and the bench gets a moving carriage', () => {
  const code = 'DTS25/M';
  const geometry = new BoxGeometry();
  const model = { geometry };
  prepareBenchModel(code, model);
  const board = createBoard(new Group(), new Map([[code, model]]));
  board.update([drag(hardware(code), 0, 'z', 120)], []);
  const pieces = board.group.children.find((m) => m.userData.part === 1).children;
  assert.equal(
    pieces.find((m) => m.geometry === model.articulated.stage.carriage).position.z,
    12.5,
  );
  assert.equal(model.geometry, geometry);
  geometry.dispose();
});
