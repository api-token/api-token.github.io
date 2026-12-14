import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Euler, MathUtils, Vector3 } from 'three';
import { mirrorMounts } from '../src/bench/mirrorMounts.js';
import { connection, mounts, stack, validMount } from '../src/bench/mounts.js';

test('tapped mirror mounts take only the matching TR stud', () => {
  for (const code of ['KM05', 'KM05T', 'KM100CP', 'KM200CP', 'KMS', 'KS05', 'KS05K', 'KS05T']) {
    assert.match(connection(mounts.TR2, code).screw, /8-32 stud/);
    assert.equal(connection(mounts['TR30/M'], code), null, code);
    assert.match(connection(mounts['TR30/M'], code + '/M').screw, /M4 stud/);
    assert.equal(connection(mounts.TR2, code + '/M'), null, code);
  }
});

test('mirror mounts reject posts of another series or thread', () => {
  const posts = ['MS1R', 'MS1R/M', 'TR2', 'TR30/M', 'RS1', 'RS25/M'];
  for (const [code, accepted] of [
    ['KM05', ['TR2']],
    ['KM05/M', ['TR30/M']],
    ['KS2', ['TR2', 'TR30/M']],
    ['POLARIS-K1', ['TR2', 'TR30/M']],
  ]) {
    for (const post of posts)
      assert.equal(!!connection(mounts[post], code), accepted.includes(post), code + ' on ' + post);
  }
});

test('dual clearance seats use a cap screw on either post, including metric Polaris optics', () => {
  for (const code of [
    'KM100-E03',
    'KM200',
    'KM200V/M',
    'KM100PM',
    'KM2536',
    'KS1-Z6',
    'KS1T',
    'KS2',
    'KS4',
    'POLARIS-K05',
    'POLARIS-K1',
    'POLARIS-K1S4',
    'POLARIS-K2',
    'POLARIS-B05G',
    'POLARIS-C2G',
    'POLARIS-K25F4/M',
    'POLARIS-K50S4/M',
  ]) {
    for (const post of ['TR2', 'TR30/M']) {
      assert.match(connection(mounts[post], code).screw, /cap screw/i, code);
      assert.equal(stack({ codes: [post, code] }).top.y, mounts[post].length);
    }
    assert.equal(connection(mounts['RS25/M'], code), null, code);
  }
});

test('each profile is a mechanical terminal and leaves optical profiles and accessories alone', () => {
  for (const code of ['KM100', 'KM100-E02', 'KS1', 'KS1RF', 'POLARIS-K1-SB', 'POLARIS-K4F4'])
    assert.equal(mirrorMounts[code], undefined, code);
  for (const [code, part] of Object.entries(mirrorMounts)) {
    assert.equal(mounts[code], part, code);
    assert.equal(part.kind, 'mount');
    assert.deepEqual(part.sockets, []);
    const post = part.base === '8-32' ? 'TR2' : 'TR30/M';
    const cad = { codes: [post, code] };
    assert.ok(validMount({ type: 'hardware', cad }), code);
    assert.equal(validMount({ type: 'mirror', cad }), false, code);
    assert.equal(stack(cad).center, null, code);
  }
});

test('CAD bore centers sit above their own seating planes, including rotated and chamfered exports', () => {
  // A point inside each bore and its distance from the post contact face (mm).
  for (const [code, point, height] of [
    ['KM05', [1.1477, -14.97637, -9.37337], 0.254],
    ['KM05T/M', [-71.03577, -54.24406, 3.937], 0.254],
    ['KM05FL', [-10.16, 0, 0], 4.572],
    ['KM100CP', [-25.56958, 0.76785, -1.08884], 6.096],
    ['KM200CP', [20.1676, -16.7005, -20.7264], 6.096],
    ['KM200', [38.1, 3.302, -8.5725], 4.826],
    ['KM200V/M', [-19.7104, 0, 15.0876], 4.826],
    ['POLARIS-B1F', [17.54166, 2.41732, 20.12418], 3.7465],
    ['KS2', [39.624, 4.826, -7.747], 4.826],
    ['KS4', [72.39, 6.35, 0], 6.35],
    ['POLARIS-K1', [-0.635, -15.748, 2.9591], 9.017],
    ['POLARIS-K1E3', [-1.8288, -9.525, 18.4277], 8.8011],
    ['POLARIS-K1S4', [25.37115, 10.2853, 32.02671], 7.0612],
  ]) {
    const { origin, rotationXYZ } = mirrorMounts[code];
    const local = new Vector3(...point).sub(new Vector3(...origin));
    local.applyEuler(new Euler(...rotationXYZ.map(MathUtils.degToRad)));
    assert.ok(local.distanceTo(new Vector3(0, height, 0)) < 1e-5, code);
  }
});
