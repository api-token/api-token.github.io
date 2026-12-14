import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePart, boardHoles, restoreBoard } from '../src/bench/layout.js';
import { attach, onBoard, stack } from '../src/bench/mounts.js';

const part = (code) => makePart(1, 'hardware', 0, 0, { cad: { codes: [code] } });
const close = (value, expected) => assert.ok(Math.abs(value - expected) < 0.001, String(value));

function connect(parent, code) {
  const assembly = attach(parent, part(code));
  assert.ok(assembly, code);
  assert.deepEqual(restoreBoard([assembly]), [assembly], code);
  return assembly;
}

test('fixed faces take only the drawing thread, including the assembled piezo kit', () => {
  for (const code of [
    'B3C',
    'B4C',
    'LB3C',
    'BP209CSA',
    'CT1A',
    'CT1B',
    'CT1P',
    'DDR05',
    'KX1G',
    'NX1',
    'XYA1',
  ]) {
    connect(part('TR30/M'), code + '/M');
    connect(part('TR2'), code);
    assert.equal(attach(part('TR30/M'), part(code)), null, code);
    assert.equal(attach(part('TR2'), part(code + '/M')), null, code);
  }
  for (const code of ['B1C', 'LB4C', 'CM1-4E', 'PZ631B', 'XPCM1', 'VK250', 'SMR2C']) {
    connect(part('TR2'), code);
    assert.equal(attach(part('TR30/M'), part(code)), null, code);
  }
  for (const code of ['DDR25/M', 'VA100C/M']) {
    connect(part('TR30/M'), code);
    assert.equal(attach(part('TR2'), part(code)), null, code);
  }
  connect(part('TR30/M'), 'K6X');
  connect(part('TR2'), 'K6X');
  assert.equal(attach(part('MS1R/M'), part('K6X')), null);
  const ring = connect(part('TR2'), 'SMR2C');
  close(stack(connect(ring, 'SM2L10').cad).top.y, 50.8 + 36.83);
  assert.equal(attach(ring, part('SM1L10')), null);
});

test('four-rod clamps match the complete cage and reserve their span', () => {
  for (const [plate, rods, wrong, codes] of [
    ['SP03', 'SR4-P4', 'ER4-P4', 'CPVMP2 HCA3-CP SCP05 SCP05T SP30 SRM05 SSP05'],
    [
      'CP02/M',
      'ER4-P4',
      'SR4-P4',
      'ARV1 ARV1F CBR1 C6W C6WR CPTR10 CPTR10/M CPTR20 CPTR20/M CPTS10/M CPTS20/M CPVM CPVMP CPVMP2 CXY1 CXY1A CXY1Q CXY1QA LCP30 SM1Z SM1ZA VA100C/M',
    ],
    ['LCP01/M', 'ER4-P4', 'SR4-P4', 'LC6W LC6WR CPVM CPVMP CXY2 CXY2A'],
  ]) {
    const support = connect(part(plate), rods);
    for (const code of codes.split(' ')) {
      connect(support, code);
      if (code !== 'CPVMP2') assert.equal(attach(part(code), part(wrong)), null, code);
    }
  }
  const short = connect(part('CP02/M'), 'ER2-P4');
  assert.equal(attach(short, part('C6W')), null);
  const rods = connect(connect(part('TR30/M'), 'CP02/M'), 'ER4-P4');
  const cube = connect(rods, 'C6W');
  const { top } = stack(cube.cad);
  close(top.y, 50.32 - 19.812);
  close(top.x, 101.6 - 4.445 - 25.4);
  close(stack(connect(cube, 'SM1L10').cad).top.y, 50.32);
  assert.equal(attach(cube, part('SM2L10')), null);
  assert.equal(attach(rods, part('LC6W')), null);
});

test('platform fasteners reserve the bracket pattern and expose the correct payload taps', () => {
  for (const suffix of ['', '/M']) {
    const metric = !!suffix;
    const parent = part(metric ? 'MB1015/M' : 'MB4');
    const correct = metric ? 'LMR1/M' : 'LMR1';
    const wrong = metric ? 'LMR1' : 'LMR1/M';
    for (const code of ['ELL7K', 'ELL10K', 'ELL8K', 'LCPB1']) {
      const base = part(code + suffix);
      assert.equal(onBoard(base.cad), metric);
      const mounted = connect(parent, code + suffix);
      assert.equal(stack(mounted.cad).top.pair.holes.length, code === 'ELL8K' ? 4 : 2);
      assert.equal(attach(part(metric ? 'MB4' : 'MB1015/M'), base), null);
      if (code !== 'LCPB1') {
        connect(mounted, correct);
        assert.equal(attach(mounted, part(wrong)), null);
      }
    }
    for (const code of ['FM90', 'KPY1']) {
      const base = part(code + suffix);
      assert.ok(onBoard(base.cad));
      connect(base, correct);
      assert.equal(attach(base, part(wrong)), null);
    }
    connect(part(metric ? 'RS25/M' : 'RS1'), 'PRM1SP1' + suffix);
  }
  assert.deepEqual(boardHoles(part('LCPB1/M')), [
    { x: -50, y: 0 },
    { x: 50, y: 0 },
  ]);
  const riser = part('PRM1SP3');
  assert.equal(boardHoles(riser).length, 4);
  connect(part('MB1015/M'), 'PRM1SP3');
  assert.equal(attach(part('MB4'), riser), null);
  const flip = stack(connect(part('FM90/M'), 'LMR1/M').cad);
  close(flip.top.y, 23.368);
  close(flip.top.z, 6.096);
});

test('clamping arms seat at the shoulder and extend only a matching tapped hole', () => {
  for (const code of ['PM1/M', 'PM2/M', 'PM3/M', 'PM3SP/M', 'PM4/M', 'PM4SP/M', 'PM5/M']) {
    connect(part('MS1/M'), code);
    assert.equal(attach(part('TR30/M'), part(code)), null);
    assert.equal(attach(part('MS1'), part(code)), null);
  }
  connect(part('MS1'), 'PM5');
  assert.equal(attach(part('TR2'), part('PM5')), null);
  const spacer = connect(part('MS1/M'), 'PM3SP/M');
  close(stack(connect(spacer, 'PM3/M').cad).top.y, 15.24 + 31.369);
});

test('tube interfaces stop at the shoulder and never offer blind rod holes or a slip fit', () => {
  for (const [thread, codes] of [
    ['SM05', 'SC6W'],
    ['SM1', 'B2C C4W CP30 CP30Q ELL15 ELL15K ELL15Z ELL15ZK'],
    ['SM2', 'LB2C LCP60'],
    ['SM3', 'SM3A95'],
  ]) {
    for (const code of codes.split(' ')) {
      connect(part(thread + 'L10'), code);
      assert.equal(attach(part(thread + 'M10'), part(code)), null, code);
      assert.equal(attach(part(thread + 'RC/M'), part(code)), null, code);
      assert.equal(attach(part(code), part('ER4-P4')), null, code);
    }
  }
  for (const code of ['SM2B2', 'SM2CEFM', 'SM2A21']) {
    connect(part('SM2M10'), code);
    assert.equal(attach(part('SM1M10'), part(code)), null);
    assert.equal(attach(part('SM2RC/M'), part(code)), null);
  }
  const tube = connect(part('SM2RC/M'), 'SM2L10');
  close(stack(connect(tube, 'SM2CEFM').cad).top.x, 26.162 / 2 + 16.179 / 2);
  const cube = connect(part('SM1L10'), 'C4W');
  close(stack(connect(cube, 'SM1L10').cad).top.x, -26.162 - 50.8);
});

test('ER spacers clamp by the round shaft, excluding the T extension tab', () => {
  for (const code of ['ER90A', 'ER90L', 'ER90C']) {
    connect(part('CP02/M'), code);
    assert.equal(attach(part('SP03'), part(code)), null);
  }
  assert.equal(attach(part('LCP01T/M'), part('ER90C')), null);
  connect(part('LCP01T/M'), 'ER90A');
});
