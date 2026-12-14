import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardHoles, makePart, validLayout } from '../src/bench/layout.js';
import { attach, connection, mounts, onBoard, stack } from '../src/bench/mounts.js';

const part = (code, angle = 0) => makePart(1, 'hardware', 0, 0, { angle, cad: { codes: [code] } });

test('DDS220 adapters require the center screw and all four arms of the cross', () => {
  for (const suffix of ['', '/M']) {
    const stage = part('DDS220' + suffix);
    const base = mounts['DDS220' + suffix];
    const code = 'DDSA03' + suffix;
    const { top } = stack(attach(stage, part(code)).cad);
    assert.equal(top.y + top.part.sockets[0].y, 62.5);
    assert.equal(top.pair.holes.length, 5);
    for (const hole of top.pair.holes) {
      const sockets = base.sockets.filter((s) => s !== hole);
      assert.equal(connection({ ...base, sockets }, code), null);
    }
    assert.equal(attach(stage, part(suffix ? 'DDSA03' : 'DDSA03/M')), null);
  }
});

test('long beds and large jacks claim all twelve fasteners and retain the carriage offset', () => {
  for (const code of ['DDS600-E/M', 'L1200/M']) {
    const stage = part(code);
    const holes = boardHoles(stage);
    assert.equal(holes.length, 12);
    assert.ok(validLayout([stage]));
    const occupied = { ...part('RS25/M'), ...holes.at(-1), id: 2 };
    assert.equal(validLayout([stage, occupied]), false);
    const inch = attach(part('MB2448'), part(code.slice(0, -2)));
    assert.equal(stack(inch.cad).top.pair.holes.length, 12);
  }
  for (const [code, x, y, z] of [
    ['DDS600-E/M', -82.9124, 50, 0],
    ['DDSM50/M', 0, 35, -25],
  ]) {
    const { items, top } = stack(attach(part(code), part('TR30/M')).cad);
    assert.deepEqual([top.x - items[0].x, top.y, top.z - items[0].z], [x, y, z]);
  }
});

test('the MVSN spacer accepts only an aligned pair of matching stage screws', () => {
  for (const suffix of ['', '/M']) {
    const spacer = part('MVSNB' + suffix);
    const code = 'MVSN1' + suffix;
    const { top } = stack(attach(spacer, part(code)).cad);
    assert.equal(top.y, 43);
    assert.equal(top.pair.holes.length, 2);
    assert.equal(attach(spacer, part(code, 90)), null);
    assert.equal(attach(spacer, part(suffix ? 'MVSN1' : 'MVSN1/M')), null);
  }
});

test('TravelMax drive variants keep inch base centers under a metric carriage', () => {
  for (const code of ['LNR50M/M', 'LNR50DD/M']) {
    const stage = part(code);
    assert.equal(onBoard(stage.cad), false);
    assert.equal(attach(part('MB3030/M'), stage), null);
    const { holes } = stack(attach(part('MB1218'), stage).cad).top.pair;
    assert.equal(holes.length, 2);
    assert.ok(Math.abs(holes[1].z - holes[0].z - 76.2) < 1e-6);
    assert.ok(attach(stage, part('RP01/M')));
    assert.equal(attach(stage, part('RP01')), null);
  }
});

test('compact stages and their adapters distinguish post threads from screw clearances', () => {
  assert.ok(attach(part('TR30/M'), part('DT12B/M')));
  assert.equal(attach(part('TR2'), part('DT12B/M')), null);
  for (const post of ['TR2', 'TR30/M']) assert.ok(attach(part(post), part('XP10X/M')));
  assert.ok(onBoard(part('DT12XY/M').cad));
  assert.equal(onBoard(part('DT12XY').cad), false);
  const dt = stack(attach(part('DT12XY/M'), part('DT12CTA/M')).cad).top;
  assert.equal(dt.pair.screw, 'M4 cap screw');
  assert.equal(dt.y, 35.63578);
  const mts = stack(attach(part('MTS25X/M'), part('MTSX625/M')).cad).top;
  assert.equal(mts.y + mts.part.sockets[0].y, 62.5);
  assert.deepEqual([mts.x, mts.z], [-38.74807, 12.5]);
});

test('dual-axis goniometers clock the top plate across the post', () => {
  for (const [suffix, post, x, z] of [
    ['', 'TR2', -8.89, -6.35],
    ['/M', 'TR30/M', -5.715, 0],
  ]) {
    const stage = part('GN2' + suffix);
    assert.ok(attach(part(post), stage));
    assert.equal(attach(part(suffix ? 'TR2' : 'TR30/M'), stage), null);
    const { top } = stack(attach(stage, part('MS05R' + suffix)).cad);
    assert.deepEqual([top.x, top.y, top.z], [x, 30.41972, z]);
    assert.equal(attach(stage, part(suffix ? 'MS05R' : 'MS05R/M')), null);
  }
});

test('Elliptec mounting lugs and brackets locate the rotating taps off the fasteners', () => {
  const board = part('MB3030/M');
  const { top } = stack(attach(board, part('ELL21/M')).cad);
  const { holes } = top.pair;
  assert.equal(holes.length, 2);
  assert.equal(holes[1].z - holes[0].z, 75);
  const taps = top.part.sockets;
  assert.equal(taps.length, 4);
  assert.ok(
    taps.every((s) => s.type === 'M3' && Math.abs(Math.hypot(s.x + 63, s.z) - 31.113) < 1e-6),
  );
  const kit = stack(attach(board, part('ELL18K/M')).cad).top;
  assert.equal(kit.pair.holes.length, 4);
  assert.equal(kit.part.sockets.length, 37);
  assert.ok(attach(part('ELL18K/M'), part('LMR1/M')));
  assert.equal(attach(part('ELL18K/M'), part('LMR1')), null);
});
