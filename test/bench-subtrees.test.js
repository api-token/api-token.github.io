import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePart, mountedOptic, nearbyCopy, restoreBoard, validLayout } from '../src/bench/layout.js';
import { attach, availableJoint, opticalLayout, splitComponent, stack } from '../src/bench/mounts.js';

const hardware = (code, angle = 0) => makePart(1, 'hardware', 0, 0, { angle, cad: { codes: [code] } });
const reload = (layout) => restoreBoard(JSON.parse(JSON.stringify(layout)));

function xy() {
  const stages = attach(hardware('DTS25/M', 90), hardware('DTS25/M', 90));
  stages.cad.travel = [{ z: 4 }, { z: -7 }];
  const mirror = mountedOptic(makePart(2, 'mirror', 0, 0, { piston: 125, tip: 1, tilt: -2 }));
  mirror.cad.yaw = 12.5;
  return attach(stages, mirror);
}

test('copy takes the base stack, the rotated upper stage and payload, or a bare upper stage', () => {
  const p = xy();
  const whole = splitComponent(p, 0);
  assert.deepEqual(whole.copy, p);
  assert.equal(whole.remaining, null);
  const { copy, remaining, parentIndex } = splitComponent(p, 1);
  assert.equal(parentIndex, 0);
  assert.deepEqual(remaining.cad, { codes: ['DTS25/M'], travel: [{ z: 4 }] });
  assert.equal(remaining.type, 'hardware');
  assert.ok(attach(remaining, copy, 0));
  assert.deepEqual(copy.cad.codes, ['DTS25/M', 'PH30/M', 'TR30/M', 'KM100']);
  assert.deepEqual(copy.cad.travel, [{ z: -7 }, null, null, null]);
  assert.equal(copy.angle, -180);
  assert.equal(stack(copy.cad).items[2].insertion.depth, 20.302);
  assert.equal(copy.cad.yaw, 12.5);
  assert.deepEqual([copy.tip, copy.tilt, copy.piston], [1, -2, 125]);
  const [source, pasted] = opticalLayout([p, copy]);
  for (const key in source.frame) assert.ok(Math.abs(source.frame[key] - pasted.frame[key]) < 1e-9);
  const bare = splitComponent(p, 2).remaining;
  const upper = splitComponent(bare, 1).copy;
  assert.deepEqual(upper.cad, { codes: ['DTS25/M'], travel: [{ z: -7 }] });
  assert.equal(upper.angle, -180);
  assert.deepEqual(reload([remaining]), [remaining]);
});

test('removing just the optic keeps its post and all ancestors, copying it includes support', () => {
  const p = xy();
  const before = JSON.stringify([p]);
  const { copy, copyIndex, remaining, parentIndex } = splitComponent(p, 4);
  assert.deepEqual(copy.cad.codes, ['PH30/M', 'TR30/M', 'KM100']);
  assert.equal(copyIndex, 2);
  assert.equal(stack(copy.cad).items[1].insertion.depth, 20.302);
  assert.equal(parentIndex, 3);
  assert.equal(remaining.type, 'hardware');
  assert.deepEqual(remaining.cad.codes, ['DTS25/M', 'DTS25/M', 'PH30/M', 'TR30/M']);
  assert.ok(attach(remaining, hardware('KM100')));
  assert.deepEqual(opticalLayout([remaining]), []);
  assert.deepEqual(reload([remaining]), [remaining]);
  assert.deepEqual(JSON.parse(before), [p]);
});

test('interleaved siblings retain their own ports, adjustments and optical role', () => {
  const cad = {
    codes: ['DTS25/M', 'PH40/M', 'PH40/M', 'TR30/M', 'TR30/M', 'LMR1/M', 'KM100'],
    parents: [0, 0, 1, 2, 3, 4],
    ports: [4, 5, 0, 0, 0, 0],
    turns: [20, 30, 0, 0, 35, 0],
    depths: [null, null, 15, 22, null, null],
    yaw: 8,
  };
  const p = makePart(1, 'mirror', 0, 0, { cad, angle: 90, piston: 300 });
  assert.ok(validLayout([p]));
  const { copy, remaining } = splitComponent(p, 1);
  assert.equal(copy.type, 'hardware');
  assert.equal(copy.angle, 110);
  assert.deepEqual(copy.cad.codes, ['PH40/M', 'TR30/M', 'LMR1/M']);
  assert.equal(copy.cad.yaw, 35);
  assert.equal(stack(copy.cad).items[1].insertion.depth, 15);
  assert.deepEqual(remaining.cad.codes, ['DTS25/M', 'PH40/M', 'TR30/M', 'KM100']);
  assert.equal(stack(remaining.cad).items[2].insertion.depth, 22);
  assert.deepEqual(opticalLayout([remaining])[0].frame, opticalLayout([p])[0].frame);
  assert.equal(remaining.piston, 300);
  const stage = stack(remaining.cad).items[0];
  assert.ok(availableJoint(stage, 'PH40/M', undefined, 4));
  assert.equal(availableJoint(stage, 'PH40/M', undefined, 5), null);
  assert.deepEqual(reload([remaining]), [remaining]);
});

test('paste skips occupied bolts and keeps repeated copies independent across reload', () => {
  const p = xy();
  const { copy } = splitComponent(p, 1);
  p.cad.travel[1].z = 2;
  const before = JSON.stringify([p]);
  const first = nearbyCopy([p], copy, 2);
  assert.equal(Math.hypot(first.x, first.y), 75);
  assert.equal(first.cad.travel[0].z, -7);
  first.cad.travel[0].z = 3;
  const second = nearbyCopy([p, first], copy, 3);
  assert.equal(second.cad.travel[0].z, -7);
  const layout = [p, first, second];
  assert.ok(validLayout(layout));
  assert.deepEqual(reload(layout), layout);
  assert.deepEqual(JSON.parse(before), [p]);
  const full = hardware('MB60120/M');
  assert.equal(nearbyCopy([full], full, 2), null);
});

test('a copied mirror keeps the tilt that only its supporting stage can supply', () => {
  const cad = {
    codes: ['XRNG-K1/M', 'PH40/M', 'TR30/M', 'KM100'],
    travel: [{ pitch: 3 }, null, null, null],
  };
  const mirror = makePart(1, 'mirror', 0, 0, { angle: 180, cad });
  const { copy, copyIndex } = splitComponent(mirror, 3);
  assert.equal(copyIndex, 3);
  const [source, pasted] = opticalLayout([mirror, copy]);
  assert.deepEqual(pasted.frame, source.frame);
  assert.deepEqual(reload([copy]), [copy]);
});

test('a four-bolt stage keeps its rotary support when the angle misses the board pattern', () => {
  const pair = attach(hardware('RP03/M'), hardware('DTS25/M'));
  pair.cad.travel = [{ yaw: 37 }, null];
  const { copy, copyIndex } = splitComponent(pair, 1);
  const placed = nearbyCopy([pair], copy, 2);
  assert.equal(stack(placed.cad).items[copyIndex].angle, 37);
  assert.deepEqual(reload([pair, placed]), [pair, placed]);
});

test('removing an automatically spaced plate leaves the other plate in place', () => {
  const rods = attach(hardware('CP02/M'), hardware('ER2-P4'));
  const first = attach(rods, hardware('CP33/M'));
  const pair = attach(first, hardware('CP02/M'), 0, 1);
  const { remaining } = splitComponent(pair, 2);
  assert.equal(stack(remaining.cad).top.x, stack(pair.cad).top.x);
  assert.deepEqual(reload([remaining]), [remaining]);
  const { copy } = splitComponent(pair, 1);
  assert.deepEqual(reload([copy]), [copy]);
});

test('a surviving branch keeps its own inlet and parent after earlier indices disappear', () => {
  const front = attach(hardware('CP02/M'), hardware('SM1L10'), 4);
  const tube = attach(hardware('SM1L10'), front);
  const stage = attach(hardware('DTS25/M'), hardware('TR30/M'), 4);
  const holder = attach(attach(stage, hardware('TR30/M'), 5, 0), hardware('SM1RC/M'));
  const p = attach(attach(holder, tube), hardware('TR30/M'), 0, 0);
  const { remaining } = splitComponent(p, 1);
  assert.deepEqual(remaining.cad.parents, [0, 1, 2, 3, 4, 0]);
  assert.deepEqual(remaining.cad.inlets, [null, null, null, 5, null, null]);
  assert.deepEqual(reload([remaining]), [remaining]);
});

test('a single part and a mounted mirror duplicate at a free hole with the original settings', () => {
  const post = hardware('TR30/M', 45);
  const mirror = mountedOptic(makePart(2, 'mirror', 25, 0, { tip: 1, piston: 25 }));
  mirror.cad.depth = 18;
  for (const [source, index] of [[post, 0], [mirror, 2]]) {
    const { copy, copyIndex } = splitComponent(source, index);
    const placed = nearbyCopy([post, mirror], copy, 3);
    assert.equal(copyIndex, index);
    assert.deepEqual(placed, { ...source, id: 3, x: placed.x, y: placed.y });
    assert.equal(Math.hypot(placed.x - source.x, placed.y - source.y), 25);
    assert.deepEqual(reload([post, mirror, placed]), [post, mirror, placed]);
  }
});

test('each rod supports the far cage plate without owning its three neighbors', () => {
  let cage = attach(hardware('TR30/M'), hardware('CP02/M'));
  for (let port = 0; port < 4; port++) cage = attach(cage, hardware('ER2'), port, 1);
  cage = attach(cage, hardware('CP33/M'));
  const tube = attach(cage, hardware('SM1L10'));
  assert.deepEqual(splitComponent(tube, 7).copy.cad.codes, tube.cad.codes);
  for (let i = 2; i <= 5; i++) {
    const { remaining, copy, copyIndex } = splitComponent(cage, i);
    assert.deepEqual(remaining.cad.codes, ['TR30/M', 'CP02/M', 'ER2', 'ER2', 'ER2']);
    assert.ok(attach(remaining, hardware('ER2'), i - 2, 1));
    assert.deepEqual(copy.cad.codes, cage.cad.codes);
    assert.equal(copyIndex, i);
    assert.deepEqual(reload([remaining]), [remaining]);
    assert.ok(nearbyCopy([cage], copy, 2));
  }
});
