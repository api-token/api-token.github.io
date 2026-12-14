import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Euler, Vector3 } from 'three';
import { supports } from '../src/bench/supports.js';
import { attach, connection, mounts, onBoard, stack } from '../src/bench/mounts.js';
import { makePart, restoreBoard } from '../src/bench/layout.js';

const part = (code) => makePart(1, 'hardware', 0, 0, { cad: { codes: [code] } });
const fit = (base, code, port) => connection(mounts[base], code, undefined, port);
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.0001, a + ' ≠ ' + b);

test('support datums put the selected CAD mounting points in the stack frame', () => {
  for (const [code, profile] of Object.entries(supports)) {
    assert.equal(mounts[code], profile, code);
    assert.ok(profile.origin.every(Number.isFinite), code);
    assert.ok(profile.sockets.length, code);
  }
  for (const [code, point] of [
    ['BA1', [0, 0, -9.144]],
    ['BA1S/M', [-6.21749, 14.99007, -3.43615]],
    ['BA2/M', [0, 4.8095, 0]],
    ['BA2T2/M', [37.4904, 25, 10]],
    ['CF125-P5', [-8.31215, -33.81125, -9.9213]],
    ['CF175', [-39.41458, 53.19478, 5.22832]],
    ['CF125C/M-P5', [0, -6.604, 0]],
    ['SCF1', [0, 40.64, 0]],
    ['PB4R', [-17.99812, 0, 0]],
    ['RB2', [0, 60.071, 22.86]],
    ['AB90AV/M', [-12.5, -16.51, 16.945]],
    ['AB90CV', [0, 17.145, -16.51]],
    ['AB90E/M', [-12.5, 16.9418, -16.51]],
    ['MAB90L', [20.1422, 4.064, -6.35]],
    ['AP90RL/M', [-70.53918, 80.22193, -13.73925]],
    ['BE2/M', [-11.97036, -18.71877, 19.33584]],
    ['CL3-P5', [-32.96951, 31.89029, -11.12823]],
    ['FP90', [15.875, 22.225, -15.89405]],
    ['KB3X3', [30.77898, 18.11676, -12.90105]],
    ['KB75/M', [-24.51105, 30.83272, 0.5983]],
  ]) {
    const { origin, rotationXYZ, rotateX, sockets } = supports[code];
    const angles = rotationXYZ ?? [rotateX ?? 0, 0, 0];
    const local = new Vector3(...point)
      .sub(new Vector3(...origin))
      .applyEuler(new Euler(...angles.map((angle) => (angle * Math.PI) / 180)));
    for (const axis of ['x', 'y', 'z']) close(local[axis], sockets[0][axis]);
  }
});

test('brackets use the exposed horizontal taps and preserve the mounting thread', () => {
  for (const code of ['AB90A', 'AB90B', 'AB90CV', 'AB90F', 'AP90RL', 'CL3V-P5']) {
    const metric = code === 'CL3V-P5' ? 'CL3V/M-P5' : code + '/M';
    assert.ok(fit(code, 'PH2'));
    assert.equal(fit(code, 'PH30/M'), null);
    assert.ok(fit(metric, 'PH30/M'));
    assert.equal(fit(metric, 'PH2'), null);
  }
  assert.ok(onBoard(part('AB90A').cad));
  assert.equal(onBoard(part('AB90B').cad), false);
  assert.ok(onBoard(part('AB90B/M').cad));
  assert.ok(fit('TR30/M', 'AB90E'));
  assert.ok(fit('AB90E', 'RS1P8'));
  assert.equal(fit('AB90E', 'RS25P4/M'), null);
  for (const code of ['MAB90A', 'MAB90L', 'MAB90C']) {
    assert.ok(fit(code, 'MS1R'));
    assert.equal(fit(code, 'MS1R/M'), null);
    const { top } = stack({ codes: ['MS1R/M', code + '/M', 'MS1R/M'] });
    close(top.x, 10);
    close(top.y, 24.9936 + 4.064);
  }
});

test('flip platforms and kinematic bases seat their two plates independently', () => {
  const flip = stack({ codes: ['TR2', 'FP90/M', 'RS25P4/M'], ports: [0, 10] });
  close(flip.top.x, 3.075);
  close(flip.top.y, 50.8 + 22.225);
  close(flip.top.z, 6.23095);
  assert.equal(fit('FP90/M', 'RS1P8'), null);
  assert.equal(fit('BE2/M', 'FP90/M'), null);
  for (const code of ['KB1X1', 'KB25/M']) {
    assert.ok(fit('TR30/M', code));
    assert.match(fit(code, 'RS1P8').screw, /below/);
    assert.equal(fit(code, 'PH2'), null);
  }
  assert.match(fit('KB75/M', 'PH2').screw, /below/);
  assert.equal(fit('KB75/M', 'PH2', 1), null);
  const base = attach(part('KB75/M'), part('PH30/M'), 1);
  close(stack(base.cad).top.z, -12.4968);
  assert.deepEqual(restoreBoard([base]), [base]);
});

test('the table screw goes through the slot and the holder screw comes from below', () => {
  for (const code of ['BA1', 'BA1R/M', 'BA1S-P5', 'BA2/M', 'BA2V', 'BA3/M', 'PB1']) {
    assert.ok(onBoard(part(code).cad));
    assert.match(fit(code, 'PH30/M').screw, /M6.*below/);
    assert.match(fit(code, 'PH2').screw, /1\/4-20.*below/);
    assert.equal(fit(code, 'RS25P4/M'), null);
    assert.equal(fit(code, 'RSHF15/M'), null);
    assert.equal(fit(code, 'BA2'), null);
  }
  const base = attach(part('BA2/M'), part('PH30/M'), 2);
  const build = attach(base, part('TR2'));
  const { top } = stack(build.cad);
  assert.deepEqual([top.x, top.z], [25, 12.4968]);
  close(top.y, 10 + 30 - 23.9);
  assert.deepEqual(restoreBoard([build]), [build]);
});

test('BA2 and BA4 separate tapped rows, counterbores, alignment holes and studs', () => {
  for (const code of ['BA2A1', 'BA2A1/M']) {
    assert.ok(fit(code, 'RS25P4/M'));
    assert.ok(fit(code, 'RS1P8'));
    assert.equal(fit(code, 'PH2'), null);
    assert.equal(mounts[code].sockets.length, 3);
  }
  assert.ok(fit('BA2A3/M', 'RS25P4/M'));
  assert.equal(fit('BA2A3/M', 'RS1P8'), null);
  assert.ok(fit('BA2T2', 'PH2'));
  assert.equal(fit('BA2T2', 'PH30/M'), null);
  assert.equal(fit('BA2T2/M', 'PH2'), null);
  assert.equal(fit('BA2S5/M', 'PH2'), null);
  assert.ok(fit('BA2S5/M', 'PH30/M'));
  assert.equal(mounts['BA2S5/M'].sockets.length, 6);
  assert.equal(mounts['BA2S6/M'].sockets.length, 9);
  for (const [code, counts] of [
    ['BA2L', { counterbore: 9, '8-32': 2 }],
    ['BA4/M', { counterbore: 9, M4: 6, M6: 10 }],
    ['BA4', { counterbore: 9, '8-32': 2, '1/4-20': 10 }],
  ]) {
    const sockets = mounts[code].sockets;
    assert.equal(new Set(sockets.map(({ x, z }) => x + ',' + z)).size, sockets.length);
    for (const [type, n] of Object.entries(counts))
      assert.equal(sockets.filter((s) => s.type === type).length, n);
  }
});

test('a fork seats the matching pedestal on the table regardless of the upper thread', () => {
  for (const [code, profile] of Object.entries(supports)) {
    const socket = profile.sockets[0];
    if (socket.type !== 'fork') continue;
    assert.equal(onBoard(part(code).cad), !profile.captive || code.includes('/M'), code);
    assert.equal(socket.y, 0);
    for (const [family, feet] of [
      ['CF', ['PH082E', 'PH20E/M', 'PH1E/M', 'RS1P', 'RS2P/M', 'RS05P4M', 'RS2P8E', 'BE1R/M']],
      ['PF', ['RSH1.5', 'RSH4/M', 'PB4R/M']],
      ['MSC', ['TRP20/M', 'MPH25', 'MSP1', 'MBE1']],
      ['SCF', ['SBE1', 'SBE2/M']],
    ]) {
      for (const foot of feet)
        assert.equal(!!fit(code, foot), socket.pedestal === family, code + ' ' + foot);
    }
    for (const foot of ['PH2ET', 'PH2', 'RS1', 'RS25P4/M', 'RSHT2', 'TR30/M', 'P1'])
      assert.equal(fit(code, foot), null, code + ' ' + foot);
    assert.equal(connection(profile, 'RS2P/M', { type: 'M6' }), null);
  }
  const holder = attach(part('CF125'), part('PH20E/M'));
  const build = attach(holder, part('TR75/M'));
  const { top } = stack(build.cad);
  assert.deepEqual([top.x, top.y, top.z], [0, 0, 50]);
  assert.deepEqual(restoreBoard([build]), [build]);
});

test('pedestal adapter shoulder heights exclude projecting studs', () => {
  for (const code of ['BE2/M', 'BE2T/M']) {
    close(stack({ codes: ['CF125', code, 'RS25P4/M'] }).top.y, 4.699);
    assert.equal(fit(code, 'RS1P8'), null);
    assert.equal(fit('PF125B', code), null);
  }
  assert.equal(fit('TR2', 'BE2'), null);
  assert.ok(fit('TR2', 'BE2T'));
  const metric = stack({ codes: ['CF175', 'BE1/M', 'PH30/M'] });
  close(metric.top.y, 4.699);
  close(metric.top.z, 50);
  const imperial = stack({ codes: ['PF125B', 'PB4R', 'P2'] });
  close(imperial.top.y, 6.096);
  assert.equal(fit('BE1/M', 'PH2'), null);
  assert.equal(fit('PB4R', 'P50/M'), null);
  assert.ok(fit('SBE2/M', 'RS25P4/M'));
  assert.equal(fit('SBE2/M', 'RS25/M'), null);
  assert.equal(onBoard(part('BE1/M').cad), false);
  assert.ok(onBoard(part('SBE2/M').cad));
  assert.equal(fit('RS4/M', 'PH2'), null);
  assert.equal(stack({ codes: ['RS4/M', 'PH30/M'] }).top.y, 4);
});

test('flexure bases respect the through bore diameter and forkless holders stop at the thumbscrew', () => {
  for (const code of ['BA2E', 'BA2E/M']) {
    assert.equal(fit(code, 'TR30/M').depth, 12.065);
    assert.ok(fit(code, 'TR2'));
    assert.equal(fit(code, 'RS2'), null);
  }
  for (const code of ['BA2F', 'RB2']) {
    assert.ok(fit(code, 'RS2'));
    assert.equal(fit(code, 'RS50/M'), null);
    assert.ok(fit(code + '/M', 'RS50/M'));
    assert.equal(fit(code + '/M', 'RS2'), null);
    assert.equal(fit(code, 'RS2P'), null);
  }
  close(stack({ codes: ['RSHF15/M', 'RS75/M'] }).top.y, 14.859);
  assert.equal(onBoard(part('RSHF15').cad), false);
});

test('mini holders take only straight Ø6 mm posts with sufficient clamp engagement', () => {
  for (const [code, holder] of Object.entries(supports)) {
    if (holder.sockets[0].type !== 'miniClamp') continue;
    for (const post of ['MS1R', 'MS3R/M']) assert.ok(fit(code, post), code);
    for (const post of ['TR30/M', 'MSP2', 'RS25/M', 'MSCB1/M']) assert.equal(fit(code, post), null);
  }
  const codes = ['MSC2', 'MBE1', 'MPH25T/M', 'MS3R'];
  const { top } = stack({ codes });
  close(top.y, 6.35 + 25 - 19);
  assert.throws(() => stack({ codes, depths: [null, null, 5.9] }), /insertion/);
  assert.throws(() => stack({ codes, depths: [null, null, 19.1] }), /insertion/);
  assert.equal(stack({ codes: ['MSL2', 'MS3R/M'] }).top.x, -25);
});

test('thread adapters bridge matching taps and fixed studs at the shoulder', () => {
  const converted = { codes: ['AS6M25E', 'PH2'] };
  close(stack(converted).top.y, 9.652);
  assert.ok(onBoard(converted));
  close(stack({ codes: ['RS016', 'PH2'] }).top.y, 4.064);
  close(stack({ codes: ['RS039', 'PH2'] }).top.y, 9.906);
  close(stack({ codes: ['RS4/M', 'PH20/M'] }).top.y, 4);
  assert.equal(onBoard(part('AS25E6M').cad), false);
  assert.equal(fit('AS6M25E', 'PH30/M'), null);
  assert.equal(fit('AS6M4M', 'KM100'), null);
  assert.ok(fit('AI6M4M', 'RS25P4/M'));
  assert.equal(fit('AI6M4M', 'RS1P8'), null);
  const post = stack({ codes: ['TR30/M', 'AS4M25E', 'PH2'] });
  close(post.top.y, 30 + 10.922);
});
