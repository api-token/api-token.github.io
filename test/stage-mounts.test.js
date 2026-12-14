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
    if (code === 'MGS60' || code === 'MGS60/M') {
      assert.equal(onBoard(part(code).cad), false, code);
      assert.equal(attach(part('MGS80'), part(code)), null);
      assert.equal(attach(part('MB3030/M'), part(code)), null);
      const assembly = attach(part('MGS80/M'), part(code));
      const { top } = stack(assembly.cad);
      assert.equal(top.pair.holes.length, 4);
      assert.equal(top.pair.locked, true);
      assert.equal(attach(assembly, part('TR30/M'), 1, 0), null);
      assert.equal(attach(part('MGS80/M'), part(code, 90)), null);
      assert.ok(validLayout([assembly]));
      continue;
    }
    if (profile.overhang) {
      assert.equal(onBoard(part(code).cad), false, code);
      const board = pattern.thread === 'M6' ? 'MB4590/M' : 'MB1836';
      for (const angle of [0, 90, -90, 180]) {
        const mounted = attach(part(board), part(code, angle));
        if (/^DDS(300|600|800)/.test(code) && angle % 180) {
          assert.equal(mounted, null, code);
        } else {
          assert.ok(mounted, code);
          assert.equal(
            new Set(stack(mounted.cad).top.pair.holes).size,
            pattern.offsets.length,
            code,
          );
        }
      }
      continue;
    }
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
      const tooLong = code.startsWith('LTS600C') && angle % 180 === 0;
      assert.equal(validLayout([stage]), !tooLong, code);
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

test('TravelMax stepper plates use all three slots and carry a rotation stage on four taps', () => {
  for (const suffix of ['', '/M']) {
    const pitch = suffix ? 25 : 25.4;
    const short = suffix ? 125 : 127;
    const long = suffix ? 175 : 177.8;
    for (const [variant, depth, dz] of [
      ['2', short, short / 2],
      ['2E', short, short / 2],
      ['S', long, suffix ? 100 : 101.55],
      ['K1', long, suffix ? 100 : 101.55],
      ['SE', long, suffix ? 99.9 : 101.55],
      ['SEK1', long, suffix ? 99.9 : 101.55],
      ...(suffix
        ? [
            ['SP100', long, 99.9],
            ['SP100S', long, 99.9],
          ]
        : []),
    ]) {
      const code = 'LNR50' + variant + suffix;
      const stage = part(code);
      const board = part(suffix ? 'MB3030/M' : 'MB1218');
      const base = attach(board, stage);
      assert.ok(base, code);
      const { holes, seat } = stack(base.cad).top.pair;
      assert.deepEqual(
        holes.map(({ x, z }) => [x - seat.x, z - seat.z].map((v) => +v.toFixed(3))),
        [
          [0, 0],
          [-pitch, depth],
          [pitch, depth],
        ],
        code,
      );
      const { top } = stack(attach(stage, part('RP01' + suffix)).cad);
      assert.deepEqual([top.x, top.y, top.z], [0, 37, dz], code);
      assert.equal(top.pair.holes.length, 4, code);
      assert.equal(attach(stage, part(suffix ? 'RP01' : 'RP01/M')), null, code);
    }
  }
});

test('manual TravelMax counterbores stay on inch centers with a metric carriage', () => {
  const board = part('MB1218');
  for (const code of [
    'LNR50/M',
    'LNR50MP20/M',
    'LNR50MP40/M',
    'LNR50MP100/M',
    'LNR50MP40S/M',
    'LNR50MP100S/M',
    'LNR50M',
  ]) {
    const assembly = attach(board, part(code));
    const { holes } = stack(assembly.cad).top.pair;
    assert.equal(holes.length, 2, code);
    assert.equal(+(holes[1].z - holes[0].z).toFixed(2), 76.2, code);
    const metric = code.endsWith('/M');
    assert.ok(connection(mounts[code], metric ? 'RP01/M' : 'RP01'), code);
    assert.equal(connection(mounts[code], metric ? 'RP01' : 'RP01/M'), null, code);
  }
});

test('GNL and CR1 variants expose the supported threads on their moving plates', () => {
  for (const code of [
    'GNL10',
    'GNL10-Z6',
    'GNL10-Z8',
    'GNL10-Z9',
    'GNL18',
    'GNL18-Z8',
    'GNL18-Z9',
    'GNL20',
    'GNL20-Z9',
  ]) {
    const stage = mounts[code];
    assert.equal(stage.sockets.length, 12, code);
    assert.ok(connection(stage, 'MS05R'), code);
    assert.equal(connection(stage, 'LMR1/M'), null, code);
    assert.equal(stack(attach(part('MB1218'), part(code)).cad).top.pair.holes.length, 2, code);
  }
  for (const code of ['GNL10/M-Z6', 'GNL18/M-Z6', 'GNL20/M-Z6']) {
    const stage = mounts[code];
    assert.equal(stage.sockets.length, 16);
    assert.ok(connection(stage, 'LMR1/M'));
    assert.deepEqual(
      boardHoles(part(code)).map((h) => h.x),
      [-25, 25],
    );
    assert.ok(stage.sockets.some((s) => s.x === 16.002 && s.z === 11.5062));
  }
  for (const suffix of ['', '/M']) {
    const stage = mounts['CR1' + suffix];
    assert.equal(stage.sockets.length, suffix ? 16 : 8);
    assert.ok(connection(stage, 'LMR1' + suffix));
    assert.ok(connection(stage, 'MS05R', undefined, stage.sockets.length - 1));
  }
});

test('MT1-Z7 uses both inch base screws and retains the narrower STEP carriage grid', () => {
  const stage = attach(part('MT401'), part('MT1-Z7'));
  assert.equal(stack(stage.cad).top.pair.holes.length, 2);
  assert.equal(attach(part('MT401/M'), part('MT1-Z7')), null);
  assert.equal(attach(stage, part('RP005')), null);
  assert.equal(stack(attach(stage, part('TR2')).cad).top.y, 30.734);
});

test('LXAH1 seats a post on the offset carriage and uses all four counterbores', () => {
  assert.equal(stack(attach(part('MB1218'), part('LXAH1')).cad).top.pair.holes.length, 4);
  const { top } = stack(attach(part('LXAH1'), part('TR2')).cad);
  assert.deepEqual([top.x, top.y, top.z], [-0.03772, 25.0006, 0.00343]);
});

test('vertical stages use every base screw and support four-bolt rotation stages', () => {
  for (const suffix of ['', '/M']) {
    const board = part(suffix ? 'MB3030/M' : 'MB1218');
    for (const [code, count, height] of [
      ['MVS005', 5, 63],
      ['MVS010', 5, suffix ? 99.5 : 100.16243],
      ['MVS05', 4, suffix ? 63.16229 : 63],
      ['MVS1', 4, 99.5],
      ['MLJ050', 4, 65],
      ['MLJ150', 4, 65],
      ['MLJ250', 4, 65],
    ]) {
      const stage = part(code + suffix);
      assert.equal(stack(attach(board, stage).cad).top.pair.holes.length, count, code);
      const { top } = stack(attach(stage, part('RP01' + suffix)).cad);
      assert.equal(top.y, height, code);
      assert.equal(top.pair.holes.length, 4, code);
      if (code.startsWith('MLJ')) assert.equal(top.x, suffix ? 25 : 25.4, code);
      else assert.ok(attach(stage, part('LMR1' + suffix)), code);
    }
  }
});

test('LTS beds reserve every slot independently of the carriage thread', () => {
  for (const suffix of ['', '/M']) {
    for (const [code, count] of [
      ['LTS150', 3],
      ['LTS150C', 3],
      ['LTS300', 5],
      ['LTS300C', 5],
      ['LTS450C', 7],
      ['LTS600C', 9],
    ]) {
      const stage = part(code + suffix);
      const metricBase = suffix || count > 5;
      const board = part(metricBase ? 'MB7575/M' : 'MB2436');
      const { holes } = stack(attach(board, stage).cad).top.pair;
      assert.equal(holes.length, count, code);
      assert.equal(+(holes[1].z - holes[0].z).toFixed(1), metricBase ? 75 : 76.2, code);
      assert.ok(attach(stage, part(suffix ? 'TR30/M' : 'TR2')), code);
      assert.equal(attach(stage, part(suffix ? 'TR2' : 'TR30/M')), null, code);
    }
  }
});
