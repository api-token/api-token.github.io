import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { makePart, validLayout } from '../src/bench/layout.js';
import { createBoard, scale, tableHeight } from '../src/bench/model.js';
import { readBenchModel } from '../src/bench/models.js';
import { kit, opticalLayout, stack } from '../src/bench/mounts.js';
import { motions, validTravel } from '../src/bench/travel.js';
import { trace } from '../src/physics.js';

const rad = Math.PI / 180;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

test('goniometers expose one or two axes and only TTR001 adds yaw', () => {
  const axes = (code) => motions(code).map((m) => m.axis);
  for (const suffix of ['', '/M']) {
    assert.deepEqual(axes('TTR001' + suffix), ['pitch', 'roll', 'yaw']);
    assert.deepEqual(axes('TTR001SP1' + suffix), []);
    assert.deepEqual(axes('XRNG1' + suffix), ['pitch']);
    assert.deepEqual(axes('XRNG2' + suffix), ['pitch']);
    assert.deepEqual(axes('XRNG-K1' + suffix), ['pitch', 'roll']);
  }
  for (const drive of ['', '-Z8', '-Z9']) {
    assert.deepEqual(axes('GNL10/M' + drive), ['pitch']);
    assert.deepEqual(axes('GNL18/M' + drive), ['pitch']);
    assert.deepEqual(axes('GNL20/M' + drive), ['pitch', 'roll']);
  }
  assert.ok(validTravel('TTR001/M', { pitch: -2, roll: 2, yaw: -5 }));
  assert.ok(!validTravel('TTR001/M', { pitch: -2.1 }));
  assert.ok(!validTravel('GNL10/M', { roll: 1 }));
  assert.ok(!validTravel('XRNG-K1/M', { yaw: 1 }));
});

test('TTR001 turns around its center tap and the rendered laser emits along the traced ray', async (t) => {
  const code = 'TTR001/M';
  const cad = { codes: [code, 'LMR1/M'], travel: [{ pitch: 2, roll: -1, yaw: 5 }, null] };
  const laser = makePart(1, 'laser', 0, 0, { cad, width: 8 });
  assert.ok(validLayout([laser]));
  const { top } = stack(cad);
  near(top.x, 25);
  near(top.z, 25);
  near(top.y, 37.5);
  const model = await readBenchModel(code);
  t.after(() => model.geometry.dispose());
  const board = createBoard(new Group(), new Map([[code, model]]));
  const { segments } = trace(opticalLayout([laser]));
  board.update([laser], segments);
  const pieces = board.group.children.find((m) => m.userData.part === 1).children;
  const fixed = pieces.find((m) => m.geometry === model.stage.fixed);
  const plate = pieces.find((m) => m.geometry === model.stage.carriage);
  near(fixed.position.length(), 0);
  near(fixed.quaternion.w, 1);
  const pivot = new Vector3(25, 37.5, 25);
  near(pivot.clone().applyMatrix4(plate.matrix).distanceTo(pivot), 0);
  const edge = new Vector3(45, 37.5, 25).applyMatrix4(plate.matrix);
  near(edge.y, 37.5 + 20 * Math.sin(2 * rad));
  const { x1, y1, height, x2, y2, height2 } = segments[4];
  near((y2 - y1) / (x2 - x1), Math.tan(5 * rad));
  near((height2 - height) / Math.hypot(x2 - x1, y2 - y1), Math.tan(2 * rad));
  const start = new Vector3(x1 * scale, tableHeight + height * scale, -y1 * scale);
  const dir = new Vector3(x2 - x1, height2 - height, y1 - y2).normalize();
  const ray = new Raycaster(start.clone().addScaledVector(dir, 1), dir.clone().negate());
  const [window] = ray.intersectObjects(pieces.filter((m) => m.userData.optic));
  near(window.distance, 1);
  near(window.face.normal.clone().transformDirection(window.object.matrixWorld).dot(dir), 1);
});

test('XRNG carries the post stack, mirror pivot and local tip through a base rotation', () => {
  const codes = ['XRNG-K1/M', ...kit('KM100').codes];
  const cad = { codes, travel: [{ pitch: 3 }, null, null, null] };
  const mirror = makePart(1, 'mirror', 0, 0, { angle: 180, cad, tip: 1 });
  assert.ok(validLayout([mirror]));
  const [rest] = opticalLayout([{ ...mirror, cad: { codes } }]);
  const [face] = opticalLayout([mirror]);
  // The XRNG plate pivots 50 mm above its base, at the central post.
  const dx = rest.x + 12.5;
  const dz = rest.height - 50;
  near(face.x, -12.5 + dx * Math.cos(3 * rad) + dz * Math.sin(3 * rad));
  near(face.height, 50 + dz * Math.cos(3 * rad) - dx * Math.sin(3 * rad));
  const laser = makePart(2, 'laser', -200, face.y, { height: face.height, width: 0 });
  const [incident, reflected] = trace([laser, face]).segments;
  near(incident.x2, face.x);
  near((reflected.height2 - reflected.height) / (reflected.x1 - reflected.x2), Math.tan(8 * rad));
});

test('GNL roll rotates the laser fan and polarization, and tilts an optic mounted across it', () => {
  const cad = { codes: ['GNL20/M-Z8', 'LMR1/M'], travel: [{ roll: 5 }, null] };
  const laser = makePart(1, 'laser', 0, 0, { cad, width: 10 });
  const [source] = opticalLayout([laser]);
  const polarizer = makePart(2, 'polarizer', 100, source.y, { height: source.height, axis: 90 });
  const result = trace([source, polarizer]);
  const starts = result.segments.filter((s) => s.x1 === source.x);
  near(starts.at(-1).height - starts[0].height, 10 * Math.sin(5 * rad));
  near(result.escaped, Math.sin(5 * rad) ** 2);
  const across = { ...laser, cad: { ...cad, yaw: 90 } };
  const [ray] = trace(opticalLayout([across])).segments;
  near((ray.height2 - ray.height) / (ray.y2 - ray.y1), Math.tan(5 * rad));
});

test('a rolled polarizing splitter directs the orthogonal power back to the laser', () => {
  const cad = { codes: ['GNL20/M', 'LMR1/M'], travel: [{ roll: 4 }, null] };
  const [pbs] = opticalLayout([makePart(1, 'pbs', 0, 0, { cad, angle: 0 })]);
  const laser = makePart(2, 'laser', -100, pbs.y, { height: pbs.height, width: 1 });
  const result = trace([laser, pbs]);
  near(result.readings.get(2).incident, Math.sin(4 * rad) ** 2);
  near(result.escaped, Math.cos(4 * rad) ** 2);
});
