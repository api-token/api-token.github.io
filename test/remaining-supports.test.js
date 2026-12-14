import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Euler, Vector3 } from 'three';
import { attach, boardPattern, connection, mounts, onBoard, stack } from '../src/bench/mounts.js';
import { makePart, restoreBoard } from '../src/bench/layout.js';

const part = (code) => makePart(1, 'hardware', 0, 0, { cad: { codes: [code] } });
const fit = (base, code, port) => connection(mounts[base], code, undefined, port);
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.0001, a + ' ≠ ' + b);

test('supplied posts seat on their shaft or pedestal and stop at the stud shoulder', () => {
  const assembly = attach(attach(part('PH30/M'), part('TH20/M')), part('NX1F/M'));
  close(stack(assembly.cad).top.y, 33);
  assert.deepEqual(restoreBoard([assembly]), [assembly]);
  assert.equal(fit('TH075', 'NX1F/M'), null);
  close(stack({ codes: ['TH075', 'MTRB3', 'MRM05'] }).top.y, 19.05 + 24.45601);
  close(stack({ codes: ['PF125B', 'BLP01/M', 'P50/M'] }).top.y, 107.696);
  assert.equal(fit('CF125', 'BLP01'), null);
  assert.equal(fit('PH30/M', 'ID5MS'), null);
  close(stack({ codes: ['MSL1', 'ID5MS/M'] }).top.z, -25);
  assert.equal(fit('ID5MS/M', 'MK11F/M'), null);
});

test('the damped post needs all four counterbores and exposes its axial thread', () => {
  assert.equal(onBoard(part('DP14').cad), false);
  assert.deepEqual(boardPattern(part('DP14/M').cad), [
    [-25, 0],
    [25, 0],
    [0, -25],
    [0, 25],
  ]);
  assert.equal(fit('P50/M', 'DP14/M'), null);
  close(stack({ codes: ['DP14/M', 'P50/M'] }).top.y, 365.506);
  assert.equal(fit('DP14', 'P50/M'), null);
});

test('STEP fastener axes align with the chosen foot and rail holes', () => {
  for (const [code, point, x] of [
    ['DP14', [17.08086, -187.706, 10.26185], 25.273],
    ['DP14/M', [20.07239, -3.80848, 10.41171], 25.273],
    ['XT34SD-750', [-25.32045, 21.98872, 125.00403], 125],
  ]) {
    const { origin, rotationXYZ } = mounts[code];
    const axis = new Vector3(...point)
      .sub(new Vector3(...origin))
      .applyEuler(new Euler(...rotationXYZ.map((angle) => (angle * Math.PI) / 180)));
    close(axis.x, x);
    close(axis.y, 0);
    close(axis.z, 0);
  }
});

test('universal plates take table screws only on the diagonal recessed from above', () => {
  assert.deepEqual(boardPattern(part('UBP2/M').cad), [
    [-25, -25],
    [25, 25],
  ]);
  assert.deepEqual(boardPattern(part('UBP3/M').cad), [
    [-37.5, 37.5],
    [37.5, -37.5],
  ]);
  assert.equal(attach(part('P50/M'), part('UBP3/M')), null);
  const plate = attach(part('MB1015/M'), part('UBP3/M'));
  assert.equal(stack(plate.cad).top.pair.holes.length, 2);
  const holder = attach(plate, part('PH30/M'));
  const { items, top } = stack(holder.cad);
  close(top.x - items[1].x, -6.25);
  close(top.z - items[1].z, -18.75);
  close(top.y - items[1].y, 10);
  assert.deepEqual(restoreBoard([holder]), [holder]);
});

test('the two halves of the kinematic base have independent screw seats', () => {
  const { top } = stack({ codes: ['KB50/M', 'P50/M'] });
  close(top.y, 25.0122);
  close(top.z, 0.0064);
  assert.ok(fit('KB50/M', 'P1'));
  assert.equal(fit('KB50/M', 'P1', 1), null);
  assert.ok(fit('KB50/M', 'P50/M', 1));
  assert.equal(fit('KB2X2', 'P50/M', 1), null);
  assert.equal(fit('KBM1/M', 'P1'), null);
  assert.ok(fit('KBM1/M', 'P50/M'));
});

test('a bracket carries hardware on its end tap, clear of the three foot screws', () => {
  const bracket = attach(part('MB1015/M'), part('VB01A/M'));
  const { top, items } = stack(attach(bracket, part('P50/M')).cad);
  assert.equal(items[1].pair.holes.length, 3);
  close(top.x - items[1].x, -62.5032);
  close(top.y - items[1].y, 152.4);
  close(stack({ codes: ['MS1R/M', 'ER90B/M', 'MK11F/M'] }).top.y, 24.9936 + 12.7);
  assert.ok(fit('TR2', 'RSX1C/M'));
  assert.equal(fit('TR2', 'RSX1P/M'), null);
  assert.equal(fit('P50/M', 'RSX1C/M'), null);
});

test('XT95 corners use the inner end taps and box covers need the outer four', () => {
  for (const code of ['XT95C1', 'XT95B50', 'XT95B100']) {
    assert.equal(onBoard(part(code).cad), false);
    assert.equal(attach(part('XT66-500'), part(code)), null);
    const assembled = attach(part('XT95-250'), part(code));
    const { top } = stack(assembled.cad);
    assert.equal(top.pair.holes.length, 4);
    close(top.x, code === 'XT95C1' ? 0 : -10.5029);
    close(top.z, -top.x);
    close(top.y, 250);
    assert.deepEqual(restoreBoard([assembled]), [assembled]);
  }
  assert.equal(fit('XT95-250', 'XT95B50'), null);
  assert.equal(fit('MS1R', 'XT34-200'), null);
  assert.ok(fit('MS1R/M', 'XT34-200'));
});

test('rail hardware uses its own tapped face, table slots or cage instead of the RLA slide', () => {
  for (const code of ['XR25-RC2/M', 'XT95RC3/M', 'RCA1']) {
    assert.equal(fit('RLA150/M', code), null);
  }
  assert.ok(fit('TR30/M', 'XR25-RC2/M'));
  assert.equal(fit('TR2', 'XR25-RC2/M'), null);
  assert.ok(fit('P50/M', 'XT95RC3/M'));
  assert.equal(fit('P1', 'XT95RC3/M'), null);
  assert.equal(boardPattern(part('XR25DR3').cad).length, 9);
  assert.equal(attach(part('MB1015/M'), part('XR25DR3')), null);
  assert.ok(attach(part('MB1224'), part('XE25DK1')));
  assert.equal(attach(part('MB1218'), part('XE25DK1')), null);
  const rods = attach(part('CP02/M'), part('ER2-P4'));
  const cage = attach(rods, part('RCA1'));
  close(stack(cage.cad).top.x, 41.91);
  close(stack(cage.cad).top.y, 20.32);
  assert.deepEqual(restoreBoard([cage]), [cage]);
  assert.equal(attach(part('SM1M10'), part('SM1E34-500')), null);
  close(stack(attach(part('SM1L10'), part('SM1E34-500')).cad).top.x, -269.494);
});
