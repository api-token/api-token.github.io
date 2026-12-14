import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flexureMounts } from '../src/bench/flexureMounts.js';
import { boardHoles, makePart, validLayout } from '../src/bench/layout.js';
import { attach, connection, mounts, onBoard, stack } from '../src/bench/mounts.js';

const part = (code, angle = 0) => makePart(1, 'hardware', 0, 0, { angle, cad: { codes: [code] } });

test('flexure hardware seats on matching bench parts and rejects incompatible fasteners', () => {
  const parents = {
    M6: ['MB3060/M', 'MB1218'],
    '1/4-20': ['MB1218', 'MB3060/M'],
    M4: ['TR30/M', 'TR2'],
    '8-32': ['TR2', 'TR30/M'],
    M3: ['RP005/M', 'RP005'],
    '4-40': ['RP005', 'RP005/M'],
  };
  for (const [code, { pattern, base, clearance }] of Object.entries(flexureMounts)) {
    const type = pattern?.thread ?? base;
    const grids = {
      M4: ['MSB15/M', 'MSB6'],
      '8-32': ['MSB6', 'MSB15/M'],
      M3: code.startsWith('LPSA')
        ? ['LPS710E/M', 'LPS710E']
        : code === 'MMP1/M'
          ? ['PY005/M', 'MTRS/M']
          : ['MTRS/M', 'LPS710E/M'],
      '4-40': ['LPS710E', 'LPS710E/M'],
    };
    const opening = /^MAX60[1-9]\/M$/.test(code)
      ? ['MB3045A/M', 'MB3045/M']
      : { PY004VX: ['MB1824A', 'MB1824'], 'PY004VX/M': ['MB4560A/M', 'MB4560/M'] }[code];
    const [parent, wrong] =
      opening ?? (clearance ? ['TR30/M', 'RS25/M'] : (pattern && grids[type]) || parents[type]);
    const assembly = attach(part(parent), part(code));
    assert.ok(assembly, code);
    assert.equal(attach(part(wrong), part(code)), null, code);
    assert.equal(onBoard(part(code).cad), type === 'M6' && !opening, code);
    if (!pattern) continue;
    const { holes } = stack(assembly.cad).top.pair;
    assert.equal(new Set(holes).size, pattern.offsets.length, code);
    assert.equal(attach(part(parent), part(code, 45)), null, code);
    if (opening) {
      for (const angle of [0, 90, 180, -90]) {
        const rotated = attach(part(parent), part(code, angle));
        assert.ok(rotated, code);
        assert.equal(new Set(stack(rotated.cad).top.pair.holes).size, pattern.offsets.length, code);
      }
      continue;
    }
    if (type !== 'M6') continue;
    for (const angle of [0, 90, 180, -90]) {
      const mounted = part(code, angle);
      const seats = boardHoles(mounted);
      assert.ok(validLayout([mounted]), code);
      assert.equal(new Set(seats.map(({ x, y }) => [x, y].join())).size, holes.length, code);
      assert.ok(
        seats.every(({ x, y }) => x % 25 === 0 && y % 25 === 0),
        code,
      );
    }
  }
});

test('the NanoMax variants use their own footprint and the NRT plate carries all four screws', () => {
  assert.deepEqual(boardHoles(part('MAX311/M')), [
    { x: -25, y: 50 },
    { x: 50, y: 50 },
    { x: 50, y: -50 },
  ]);
  const shifted = stack(attach(part('MAX311D/M'), part('PDR1/M')).cad).top;
  assert.ok(Math.abs(shifted.z - 2.2) < 1e-6);
  const plate = part('AMA055/M');
  const stage = attach(plate, part('MAX301/M'));
  const { top } = stack(stage.cad);
  assert.equal(top.pair.holes.length, 4);
  assert.deepEqual([top.x, top.y, top.z], [2, 6.4, 0]);
  const mount = stack(attach(stage, part('PDR1/M')).cad).top;
  assert.deepEqual([mount.x, mount.y, mount.z], [-40.2, 68.9, 8.2]);
  assert.equal(attach(plate, part('MAX301')), null);
  const parent = mounts['AMA055/M'];
  const center = parent.sockets.findIndex(({ x, z }) => x === 2 && z === 0);
  for (const bolt of top.pair.holes) {
    const sockets = parent.sockets.map((s) => (s === bolt ? { ...s, y: s.y - 1 } : s));
    assert.equal(connection({ ...parent, sockets }, 'MAX301/M', undefined, center), null);
  }
});

test('six-axis slots are staggered and change sides on left-handed stages', () => {
  const right = part('MAX601D/M');
  const left = part('MAX607L/M');
  assert.deepEqual(boardHoles(right), [
    { x: -125, y: 0 },
    { x: -125, y: -50 },
    { x: 125, y: 25 },
    { x: 125, y: -25 },
  ]);
  assert.deepEqual(
    boardHoles(left),
    boardHoles(right).map(({ x, y }) => ({ x: -x, y })),
  );
  const rightTap = stack(attach(right, part('PDR1/M')).cad).top;
  const leftTap = stack(attach(left, part('PDR1/M')).cad).top;
  assert.deepEqual([rightTap.x, rightTap.y, rightTap.z], [32.6, 147, 48.2]);
  assert.deepEqual([leftTap.x, leftTap.y, leftTap.z], [-57.6, 147, 48.2]);
});

test('the MicroBlock sits on three adapter taps with its grooved platform at the raised height', () => {
  for (const suffix of ['', '/M']) {
    const plate = part('AMA181' + suffix);
    const stage = attach(plate, part('MBT616' + suffix));
    assert.equal(stack(stage.cad).top.pair.holes.length, 3);
    assert.equal(attach(plate, part('MBT616' + suffix, 90)), null);
    const post = attach(stage, part('PDR1' + suffix));
    assert.ok(Math.abs(stack(post.cad).top.y - 75.98) < 1e-6);
  }
});

test('the ORIC base preserves the slot offset and the voice coil exposes the two flange taps', () => {
  const stage = stack(attach(part('PD3B'), part('PDR1')).cad).top;
  assert.deepEqual([stage.x, stage.y, stage.z], [-12.7, 9.5, -0.075]);
  const centered = stack(attach(part('PD1B2/M'), part('PDR1/M')).cad).top;
  assert.deepEqual([centered.x, centered.y, centered.z], [0, 9.5, -12.5]);
  const coil = part('VC250/M');
  assert.equal(attach(coil, part('RS25/M')), null);
  const rotary = stack(attach(coil, part('PDXR1/M')).cad).top;
  assert.deepEqual([rotary.x, rotary.y, rotary.z], [-6.25, 44.45, 0]);
  assert.equal(attach(coil, part('PDXR1')), null);
  const piezo = attach(part('AMA029A/M'), part('APF705'));
  const tip = stack(attach(piezo, part('VC063/M')).cad).top;
  assert.ok(Math.abs(tip.y - 80.52633) < 1e-6);
  assert.equal(attach(piezo, part('VC063')), null);
});

test('the PY005 kit takes an inch grid even with metric top taps', () => {
  const stage = attach(part('MB1218'), part('PY005-K1/M'));
  assert.equal(stack(stage.cad).top.pair.holes.length, 4);
  assert.equal(attach(part('MB3060/M'), part('PY005-K1/M')), null);
  assert.ok(attach(stage, part('PDR1/M')));
  assert.equal(attach(stage, part('PDR1')), null);
});
