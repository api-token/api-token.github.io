import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePart, validLayout } from '../src/bench/layout.js';
import { attach, detachTop, kit, mounts, opticalLayout, stack } from '../src/bench/mounts.js';
import { readBenchModel } from '../src/bench/models.js';
import { motions } from '../src/bench/travel.js';

const hardware = (codes) => makePart(1, 'hardware', 0, 0, { cad: { codes } });
const lens = () => makePart(2, 'lens', 0, 0, { cad: kit('LMR1/M') });
const rig = () => attach(attach(hardware(['DTS25/M']), hardware(['RP01/M'])), lens());
const moved = (p, travel) => ({ ...p, cad: { ...p.cad, travel } });

test('every adjustable stage is a known stage with a finite range', () => {
  for (const [code, part] of Object.entries(mounts)) {
    for (const { axis, min, max } of motions(code)) {
      assert.equal(part.kind, 'stage', code);
      assert.ok(['x', 'y', 'z', 'yaw'].includes(axis), code);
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

test('illustrated stages draw a separate carriage', async () => {
  for (const code of ['DTS25/M', 'RP01/M', 'MS1/M', 'PT1/M']) {
    const { stage, geometry } = await readBenchModel(code);
    assert.ok(stage, code);
    const count = (g) => g.attributes.position.count;
    assert.equal(count(stage.fixed) + count(stage.carriage), count(geometry), code);
  }
  assert.equal((await readBenchModel('TR30/M')).stage, undefined);
});
