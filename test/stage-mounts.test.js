import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardHoles, makePart, validLayout } from '../src/bench/layout.js';
import { attach, connection, mounts, onBoard, stack } from '../src/bench/mounts.js';
import { stageMounts } from '../src/bench/stageMounts.js';

const part = (code, angle = 0) => makePart(1, 'hardware', 0, 0, { angle, cad: { codes: [code] } });

test('each stage pattern reserves a complete set of distinct board holes at every quarter turn', () => {
  for (const [code, profile] of Object.entries(stageMounts)) {
    assert.equal(mounts[code], profile, code);
    const { pattern, sockets } = profile;
    const positions = sockets.map(({ x, z }) => [x.toFixed(3), z.toFixed(3)].join(','));
    assert.equal(new Set(positions).size, sockets.length, code);
    if (!pattern) continue;
    assert.equal(connection(mounts['RS25/M'], code), null, code);
    assert.equal(connection(mounts.RS1, code), null, code);
    if (pattern.thread === '1/4-20') {
      assert.equal(onBoard(part(code).cad), false, code);
      continue;
    }
    for (const angle of [0, 90, -90, 180]) {
      const stage = part(code, angle);
      assert.ok(onBoard(stage.cad), code);
      const holes = boardHoles(stage);
      assert.equal(
        new Set(holes.map(({ x, y }) => x + ',' + y)).size,
        pattern.offsets?.length ?? 4,
        code,
      );
      assert.ok(
        holes.every(({ x, y }) => x % 25 === 0 && y % 25 === 0),
        code,
      );
      assert.ok(validLayout([stage]), code);
    }
  }
});

test('inch stage patterns bolt to an inch breadboard and metric patterns do not', () => {
  for (const board of ['MB4', 'MB1218']) {
    for (const [code, count] of [
      ['PR01', 4],
      ['XR25C', 4],
      ['XYR1', 4],
      ['MT1', 2],
      ['PT1', 2],
    ]) {
      const assembly = attach(part(board), part(code));
      assert.equal(stack(assembly.cad).top.pair.holes.length, count, board + ' ' + code);
      assert.equal(attach(part(board), part(code + '/M')), null, board + ' ' + code + '/M');
    }
  }
  assert.ok(attach(part('MB1218'), part('M30X')));
  assert.equal(attach(part('MB1218'), part('M30X/M')), null);
});

test('translation stages require both screws on the chosen axis of their base plate', () => {
  for (const suffix of ['/M', '']) {
    const base = part('PT101' + suffix);
    const stage = 'PT1' + suffix;
    assert.equal(attach(base, part(stage, 90)), null);
    assert.equal(attach(base, part(stage, 45)), null);
    const assembly = attach(base, part(stage));
    const { top } = stack(assembly.cad);
    assert.equal(top.pair.holes.length, 2);
    assert.equal(top.y, 9.144);
    assert.equal(top.part.sockets.length, 16);
    assert.equal(top.angle, 0);
    assert.ok(attach(base, part(stage, 180)));
    assert.equal(attach(base, part(suffix ? 'PT1' : 'PT1/M')), null);
    const mt = attach(part('MT401' + suffix), part('MT1' + suffix + '-Z9'));
    assert.equal(stack(mt.cad).top.y, 10.16);
    if (suffix) {
      const plate = attach(mt, part('MT406/M'));
      assert.equal(stack(plate.cad).top.part.sockets.length, 28);
    }
  }
});

test('rotation, positioning and goniometer patterns reject incomplete or misaligned joints', () => {
  const base = mounts['M30X/M'];
  for (const [code, count] of [
    ['XR25C/M', 4],
    ['XRR1/M', 4],
    ['RP03/M', 4],
    ['TTR001SP1/M', 4],
    ['GNL20/M-Z8', 2],
  ]) {
    const { holes } = connection(base, code);
    assert.equal(holes.length, count);
    for (const hole of holes) {
      const sockets = base.sockets.filter((s) => s !== hole);
      assert.equal(connection({ ...base, sockets }, code), null);
    }
  }
  const narrow = { ...base, sockets: base.sockets.filter((s) => Math.abs(s.z) <= 25) };
  assert.ok(connection(narrow, 'XR25C/M'));
  assert.equal(connection(narrow, 'XR25C/M', undefined, 0, 90), null);
  assert.equal(connection(narrow, 'XR25C/M', undefined, 0, 45), null);
  const rotated = connection(narrow, 'GNL20/M-Z8', undefined, 0, 90);
  assert.deepEqual(
    rotated.holes.map(({ x, z }) => [x, z]),
    [
      [-25, 0],
      [25, 0],
    ],
  );
  assert.equal(connection(narrow, 'XR25C'), null);
  const fine = connection(mounts['DTS25V/M'], 'PR005/M');
  assert.deepEqual(
    fine.holes.map(({ x, z }) => [x, z]),
    [
      [-12.5, -12.5],
      [-12.5, 12.5],
      [12.5, -12.5],
    ],
  );
});

test('center taps and the MS adapter distinguish threaded studs from cap screws', () => {
  const slide = attach(part('TR30/M'), part('MS1S/M'));
  assert.equal(attach(part('TR30/M'), part('MS1S')), null);
  assert.equal(attach(slide, part('DT12')), null);
  const adapter = attach(slide, part('MS103/M'));
  assert.equal(stack(adapter.cad).top.pair.screw, 'M4 cap screw');
  assert.equal(connection(mounts['RS25/M'], 'MS103/M'), null);
  const dt = attach(adapter, part('DT12/M'));
  assert.ok(Math.abs(stack(dt.cad).top.y - (30 + 18.415 + 8.255)) < 1e-6);
  assert.ok(attach(part('LNR25D/M'), part('RP005/M')));
  assert.equal(attach(part('LNR25D/M'), part('RP01/M')), null);
  assert.equal(attach(part('LNR25D/M'), part('RP005')), null);
});

test('the TTR stage uses all three feet on the height adapter, clear of its four cross bolts', () => {
  const assembly = attach(part('TTR001SP1/M'), part('TTR001/M'));
  const { top } = stack(assembly.cad);
  assert.equal(top.pair.holes.length, 3);
  assert.equal(top.y + top.part.sockets[0].y, 62.5);
  assert.equal(top.x + top.part.sockets[0].x, 0);
  assert.equal(top.z + top.part.sockets[0].z, 0);
  assert.equal(attach(part('TTR001SP1/M'), part('TTR001')), null);
});
