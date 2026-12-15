import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Euler, MathUtils, Vector3 } from 'three';
import { accessoryMounts } from '../src/bench/accessoryMounts.js';
import { catalogPart, makePart, restoreBoard } from '../src/bench/layout.js';
import { attach, connection, mounts, onBoard, stack, validMount } from '../src/bench/mounts.js';

const posts = {
  '4-40': 'MS1R',
  M3: 'MS1R/M',
  '8-32': 'TR2',
  M4: 'TR30/M',
  '1/4-20': 'RS1',
  M6: 'RS25/M',
};

function hardware(id, code) {
  return makePart(id, 'hardware', 0, 0, { cad: { codes: [code] } });
}

test('accessories snap onto compatible posts and restore as mechanical parts', () => {
  for (const [code, profile] of Object.entries(accessoryMounts)) {
    assert.deepEqual(mounts[code].origin, profile.origin, code);
    assert.equal(profile.kind, 'mount', code);
    assert.ok(profile.origin.length === 3 && profile.origin.every(Number.isFinite), code);
    assert.ok(profile.clearance || posts[profile.base], code);
    assert.equal(onBoard({ codes: [code] }), profile.base === 'M6', code);
    for (const [thread, post] of Object.entries(posts)) {
      const assembly = attach(hardware(1, post), catalogPart(2, { codes: [code] }));
      const allowed = profile.clearance ? ['8-32', 'M4'].includes(thread) : thread === profile.base;
      assert.equal(!!assembly, allowed, code + ' on ' + post);
      if (!allowed) continue;
      const { top, center } = stack(assembly.cad);
      assert.equal(top.y, mounts[post].length, code);
      const optic = profile.optics || profile.head;
      assert.equal(center, optic ? top.y + profile.center : null, code);
      assert.equal(validMount({ type: 'lens', cad: assembly.cad }), false, code);
      assert.deepEqual(restoreBoard([assembly]), [assembly], code);
    }
  }
});

test('tapped accessories take only their own post thread and clearance seats take TR posts', () => {
  for (const [code, accepted] of [
    ['KC1', ['TR2']],
    ['KC1/M', ['TR30/M']],
    ['SP06T', ['MS1R']],
    ['SP06T/M', ['MS1R/M']],
    ['KCB1PB/M', ['RS25/M']],
    ['KA05TA', ['TR2', 'TR30/M']],
  ]) {
    for (const post of Object.values(posts))
      assert.equal(!!connection(mounts[post], code), accepted.includes(post), code + ' on ' + post);
  }
});

test('drawing callouts distinguish cap screws from post taps and cage locks', () => {
  for (const code of ['KA05TA', 'KA1D', 'KA2', 'K5X1', 'K6XS', 'FH2', 'C127TC', 'CH1A']) {
    for (const post of ['TR2', 'TR30/M'])
      assert.match(connection(mounts[post], code).screw, /cap screw/i, code);
  }
  for (const code of ['KC1', 'KC2-T', 'SHCP05', 'GM100', 'FW6', 'SPT1', 'FBA', 'VS100']) {
    assert.match(connection(mounts.TR2, code).screw, /8-32 stud/, code);
    assert.match(connection(mounts['TR30/M'], code + '/M').screw, /M4 stud/, code);
  }
  assert.equal(accessoryMounts['SP06T/M'].base, 'M3');
  assert.equal(accessoryMounts['KCB1PB/M'].base, 'M6');
  assert.equal(accessoryMounts['FBC-780-FC'].base, 'M6');
  assert.equal(accessoryMounts['FBP-C-SMA'].base, 'M6');
  for (const code of ['FDM12', 'FMM1F', 'ER1', 'SM1A1', 'IDA12-P5', 'POLARIS-K4F4'])
    assert.equal(accessoryMounts[code], undefined, code);
});

test('the CAD bore axis points up from the post seat even on rotated or recessed faces', () => {
  // Points in the cylindrical portion of the bore, in the original CAD coordinates.
  for (const [code, point, height] of [
    ['KA1', [19.48272, -18.3388, 16.51], 7.0612],
    ['K5X1', [25.4, 8.382, 7.747], 8.382],
    ['CH1A', [11.43, 0, -52.578], 5.842],
    ['CH2B', [11.43, 10.668, -0.762], 5.842],
    ['FH2', [25.4, 4.445, -1.397], 1.397],
    ['SP05/M', [-13.97, 0, -4.445], 6.35],
    ['SP15/M', [29.76254, 22.79369, 29.7889], 6.35],
    ['KC1XY', [10.84573, -9.67384, -30.42117], 0.254],
    ['KC2T/M', [38.69287, -33.23166, -34.35045], 0.254],
    ['K10CR2', [0, 33.5, 1.5], 6.5],
    ['KCB1PB/M', [6.35, -6.35, -19.177], 7.62],
    ['FCM/M', [-25.09531, 6.3286, 3.07868], 0.127],
  ]) {
    const { origin, rotationXYZ = [0, 90, 0] } = mounts[code];
    const pointOnPost = new Vector3(...point).sub(new Vector3(...origin));
    pointOnPost.applyEuler(new Euler(...rotationXYZ.map(MathUtils.degToRad)));
    assert.ok(pointOnPost.distanceTo(new Vector3(0, height, 0)) < 1e-5, code);
  }
});
