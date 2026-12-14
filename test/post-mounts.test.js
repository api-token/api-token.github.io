import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Euler, Vector3 } from 'three';
import { attach, detachTop, forBoard, mounts, onBoard, stack, tapAt } from '../src/bench/mounts.js';
import { fits, makePart, restoreBoard, validLayout } from '../src/bench/layout.js';
import { benchCatalog, previewRotation, readBenchModel } from '../src/bench/models.js';
import { cubeTaps, postMounts } from '../src/bench/postMounts.js';

function part(code, id = 1) {
  const cad = { codes: [code] };
  if (cubeTaps.has(code)) cad.taps = [cubeTaps.get(code)];
  return makePart(id, 'hardware', 0, 0, { cad });
}

test('short post taps and multi-bore mounts use the thread on the post face', () => {
  for (const code of [
    'CP02',
    'CP03',
    'CP14',
    'CP33T',
    'CP35',
    'CP37',
    'LCP33',
    'FMP1',
    'CFS1',
    'RSP1',
    'PRM1',
    'SM1RC',
    'NX1N',
    'KC1-PZ',
    'KC1-T-PZ',
    'PIM05',
    'PIM1',
    'PGM1SE',
    'NDM2',
    'NDM4',
    'SCL04',
    'RSP1X225',
    'SM1ZB',
  ]) {
    const metric = part(code + '/M');
    assert.ok(attach(part('TR30/M'), metric), code);
    assert.equal(attach(part('TR2'), metric), null, code);
    if (postMounts[code]) {
      assert.ok(attach(part('TR2'), part(code)), code);
      assert.equal(attach(part('TR30/M'), part(code)), null, code);
    }
  }
  const posts = {
    M3: 'MS1R/M',
    '4-40': 'MS1R',
    M4: 'TR30/M',
    '8-32': 'TR2',
    M6: 'RS25/M',
    '1/4-20': 'RS1',
  };
  for (const code of Object.keys(postMounts)) {
    const post = postMounts[code].clearance ? 'TR30/M' : posts[postMounts[code].base];
    const assembly = attach(part(post), { ...part(code), angle: 45 });
    assert.ok(assembly, code);
    assert.equal(stack(assembly.cad).top.angle, 45, code);
    assert.deepEqual(restoreBoard([assembly]), [assembly], code);
  }
  assert.equal(attach(attach(part('TR2'), part('FMP1')), part('LMR1')), null);
  const plate = attach(part('TR30/M'), part('CP45/M'));
  assert.equal(stack(attach(plate, part('KM05/M')).cad).top.y, 70.64);
  assert.equal(attach(plate, part('KM05')), null);
});

test('iris packs seat on the housing flat and retain the thread before the pack suffix', () => {
  for (const size of [12, 15, 20, 25]) {
    const metric = part('IDA' + size + '/M-P5');
    const imperial = part('IDA' + size + '-P5');
    assert.ok(attach(part('TR30/M'), metric));
    assert.ok(attach(part('TR2'), imperial));
    assert.equal(attach(part('TR2'), metric), null);
    assert.equal(attach(part('TR30/M'), imperial), null);
  }
  assert.deepEqual(mounts['IDA25-P5'].origin, [-39.46273, -39.51498, 68.32535]);
  assert.deepEqual(mounts['IDA25/M-P5'].origin, [0, -21.463, -0.1143]);
});

test('mini lens mounts and M6 accessories require their own post sizes', () => {
  for (const [code, post, wrong] of [
    ['MLH05', 'MS1R', 'MS1R/M'],
    ['MLH05/M', 'MS1R/M', 'MS1R'],
    ['MLH8/M', 'MS1R/M', 'MS1R'],
    ['PC2/M', 'RS25/M', 'RS1'],
    ['FOFMS/M-UV', 'RS25/M', 'RS1'],
  ]) {
    assert.ok(attach(part(post), part(code)), code);
    assert.equal(attach(part(wrong), part(code)), null, code);
    assert.equal(attach(part('TR30/M'), part(code)), null, code);
  }
});

test('the inward axis of each rotated post bore points up in the CAD preview', () => {
  for (const [code, inside] of [
    ['PC2/M', [-7.1628, 0, 0]],
    ['RSP1X225/M', [-3.55826, 36.68555, 45.89284]],
    ['SM1ZB/M', [0, 25.4, 5.588]],
    ['SCL04/M', [-16.91031, -65.20645, 14.18424]],
    ['KC1-PZ/M', [14.09919, 27.43073, 21.92655]],
    ['PGM1SE/M', [-92.8365, 28.93374, 55.67666]],
    ['PIM1', [-134.60452, 14.37631, 44.6963]],
  ]) {
    const degrees = previewRotation({ info: { code } });
    const axis = new Vector3(...inside).sub(new Vector3(...mounts[code].origin));
    axis.applyEuler(new Euler(...degrees.map((n) => (n * Math.PI) / 180)));
    assert.ok(axis.y > 0 && Math.hypot(axis.x, axis.z) < 0.001, code);
  }
});

test('kinematic platforms seat on narrow posts with the payload taps facing up', () => {
  const platform = attach(part('TR30/M'), part('KM200B/M'));
  const { top } = stack(platform.cad);
  assert.equal(top.part.sockets.length, 9);
  const center = stack(attach(platform, part('TR30/M')).cad).top;
  assert.ok(Math.abs(center.x - 19.7104) < 1e-5);
  assert.ok(Math.abs(center.z - 19.7104) < 1e-5);
  assert.ok(Math.abs(center.y - 57.1145) < 1e-5);
  assert.ok(attach(platform, part('KM05/M')));
  assert.equal(attach(platform, part('KM05')), null);
  assert.equal(attach(part('MS1/M'), part('KM200B/M')), null);
  assert.equal(attach(part('PLS-P246/M'), part('KM200B/M')), null);
  assert.equal(attach(attach(part('TR2'), part('KM100B')), part('KM05')), null);
  for (const code of ['KM100B/M', 'POLARIS-K1M4/M', 'POLARIS-K1M4']) {
    const base = attach(part('TR2'), part(code));
    assert.ok(attach(base, part(code.endsWith('/M') ? 'KM05/M' : 'KM05')));
  }
});

test('cubes turn over for the matching tap and leave their other mounting hole available', () => {
  for (const [code, tap] of cubeTaps) {
    const cube = part(code);
    const parent = {
      M4: 'TR30/M',
      '8-32': 'TR2',
      M6: 'RS25/M',
      '1/4-20': 'RS1',
      M3: 'MS1R/M',
      '4-40': 'MS1R',
    };
    for (const type of [tap.type, tap.exit.type]) {
      const next = attach(part(parent[type]), cube);
      assert.ok(next, code);
      assert.equal(tapAt(next.cad, 1).type, type, code);
      assert.deepEqual(restoreBoard([next]), [next]);
      assert.deepEqual(detachTop(next.cad), part(parent[type]).cad);
    }
    assert.equal(onBoard(forBoard(cube.cad)), [tap.type, tap.exit.type].includes('M6'));
  }
  const cube = part('KCB1C/M');
  cube.cad = forBoard(cube.cad);
  const stage = attach(part('DTS25/M'), cube);
  const bridge = attach(part('TR30/M'), cube);
  assert.ok(attach(stage, part('CP02/M')));
  assert.equal(attach(stage, part('TR30/M')), null);
  assert.ok(attach(bridge, part('TR30/M')));
  assert.equal(attach(part('TR30/M'), attach(cube, part('CP02/M'))), null);
  const fixed = structuredClone(cube);
  delete fixed.cad.taps[0].reversible;
  assert.equal(attach(part('TR30/M'), fixed), null);
});

test('post variants leave the correct thread available above the board or clamp', () => {
  for (const code of ['P100/M', 'RS3P/M', 'RS100T/M']) {
    assert.ok(onBoard(part(code).cad), code);
    assert.ok(attach(part(code), part('PH40/M')));
    assert.equal(attach(part(code), part('PH2')), null);
  }
  for (const code of [
    'TR30/M-JP',
    'TRP25/M',
    'TRP50/M',
    'TR75T/M',
    'TRT2/M',
    'PLS-P246/M',
    'PLS-H373/M',
  ]) {
    const post = part(code);
    assert.ok(onBoard(post.cad), code);
    assert.ok(attach(post, part('KM05/M')), code);
    assert.ok(attach(post, part('POLARIS-K1')), code);
    assert.equal(attach(post, part('KM05')), null);
  }
  for (const code of ['TR30/M-JP', 'TRP25/M', 'PLS-P246/M', 'MS1R/M'])
    assert.equal(attach(part('PH40/M'), part(code)), null, code);
  assert.ok(attach(part('PH40/M'), part('PLS-H373/M')));
  assert.ok(attach(part('PH40/M'), part('ID25/M')));
  assert.equal(attach(part('ID25/M'), part('KM05/M')), null);
  assert.ok(attach(part('RP005/M'), part('MS1R/M')));
  assert.equal(attach(part('MS1R/M'), part('KM100')), null);
  assert.equal(attach(part('MS1R/M'), part('MSCB1')), null);
  assert.ok(attach(part('MS1R/M'), part('MSCB1/M')));
});

test('an offset UPH sleeve reserves the space under its post as the holder turns', () => {
  const holder = part('UPH40/M');
  const post = { ...part('TR30/M', 2), x: -25 };
  assert.equal(fits([post], holder), false);
  assert.equal(fits([holder], post), false);
  assert.equal(fits([post], { ...holder, angle: 180 }), true);
  assert.equal(fits([], { ...holder, x: -575 }), false);
  const loaded = restoreBoard([holder, post]);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].cad.face, 0);
  assert.deepEqual(loaded[1], post);
  assert.deepEqual(restoreBoard(loaded), loaded);
});

test('new profiles do not reinterpret a previously saved manual mounting point', () => {
  const legacy = part('FMP1');
  const tap = { type: '8-32', point: [0, -22.098, -3.175], side: -1, axis: 1, index: 1 };
  legacy.cad.taps = [tap];
  const assembly = attach(part('TR2'), legacy);
  assert.ok(validLayout([assembly]));
  assert.deepEqual(restoreBoard([assembly]), [assembly]);
  assert.deepEqual(stack(assembly.cad).top.part.origin, tap.point);
  assert.deepEqual(mounts['CP02/M'].origin, [0, -20.32, 0]);
});

test('illustrated stacks are available without importing a CAD folder', async () => {
  const catalog = benchCatalog();
  for (const code of [
    'KM05/M',
    'KM100',
    'KS1',
    'CP02/M',
    'FMP1',
    'PLS-P246/M',
    'POLARIS-K1',
    'RSHT2/M',
    'RS75/M',
    'P100/M',
  ]) {
    assert.ok(catalog.get(code).illustrated, code);
    const model = await readBenchModel(code);
    assert.ok(model.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(Math.abs(model.info.min[1]) < 0.001, code);
    if (mounts[code].faceOffset)
      assert.ok(Math.abs(model.info.max[2] - mounts[code].faceOffset) < 0.001, code);
    model.geometry.dispose();
  }
});
