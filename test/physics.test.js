import assert from 'node:assert/strict';
import test from 'node:test';

import { trace } from '../src/physics.js';

const POWER = 10;
const CLIPPING = 0.005 * POWER;
const radians = (degrees) => (degrees * Math.PI) / 180;

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} is not within ${tolerance} of ${expected}`,
  );
}

const laser = (extra) => ({
  id: 1,
  type: 'laser',
  x: -400,
  y: 0,
  angle: 0,
  power: POWER,
  axis: 0,
  width: 10,
  ...extra,
});
const meter = (extra) => ({ id: 9, type: 'detector', x: 400, y: 0, angle: 180, ...extra });

function ledger({ readings, absorbed, escaped, truncated }) {
  let detected = 0;
  for (const reading of readings.values()) detected += reading.detected;
  return detected + absorbed + escaped + truncated;
}

const detected = (parts, id = 9) => trace(parts).readings.get(id).detected;

test('a free beam runs to the board edge and escapes', () => {
  const exits = [
    [0, 540, 0],
    [90, 0, 255],
    [180, -540, 0],
    [270, 0, -255],
    [45, 255, 255],
  ];
  for (const [angle, x, y] of exits) {
    const result = trace([laser({ x: 0, y: 0, angle, width: 0 })]);
    near(result.escaped, POWER);
    near(ledger(result), POWER);
    for (const segment of result.segments) {
      near(segment.x2, x, 1e-9);
      near(segment.y2, y, 1e-9);
    }
  }
});

test('nine evenly spaced rays, centre and both edges included, represent the beam', () => {
  const { segments } = trace([laser({ x: 0, width: 16 })]);
  assert.deepEqual(
    segments.map((segment) => segment.y1),
    [-8, -6, -4, -2, 0, 2, 4, 6, 8],
  );
  for (const segment of segments) near(segment.brightness, POWER);
});

test('every part gets a reading, lit or not', () => {
  const parts = [laser(), { id: 2, type: 'mirror', x: 0, y: 200, angle: 90 }, meter({ y: -200 })];
  const { readings } = trace(parts);
  assert.equal(readings.size, 3);
  for (const id of [1, 2, 9]) assert.deepEqual(readings.get(id), { incident: 0, detected: 0, spot: 0 });
  assert.equal(trace([]).readings.size, 0);
  assert.deepEqual(trace([laser({ power: 0 })]).segments, []);
});

test('an unknown part type is rejected', () => {
  assert.throws(() => trace([{ id: 1, type: 'prism', x: 0, y: 0, angle: 0 }]), TypeError);
});

test('detector power and spot width exclude the mount and back face', () => {
  const front = trace([laser({ width: 12 }), meter()]);
  near(front.readings.get(9).detected, POWER);
  near(front.readings.get(9).spot, 12);
  const clipped = trace([laser({ y: 30, width: 10 }), meter()]);
  near(clipped.readings.get(9).incident, POWER);
  near(clipped.readings.get(9).detected, POWER / 2, CLIPPING);
  near(clipped.readings.get(9).spot, 5, 0.01);
  const back = trace([laser(), meter({ angle: 0 })]);
  near(back.readings.get(9).detected, 0);
  near(back.readings.get(9).spot, 0);
  near(back.absorbed, POWER);
});

test('a closed iris blocks even the central ray and a focused beam', () => {
  const iris = { id: 3, type: 'iris', x: 0, y: 0, angle: 0, opening: 0 };
  const lens = { id: 2, type: 'lens', x: -200, y: 0, angle: 0, focal: 200 };
  for (const path of [
    [laser(), iris, meter()],
    [laser(), lens, iris, meter()],
  ]) {
    const result = trace(path);
    near(result.absorbed, POWER);
    near(result.readings.get(9).detected, 0);
  }
});

test('a tilted detector sees a wider footprint', () => {
  const { readings } = trace([laser({ width: 12 }), meter({ angle: 150 })]);
  near(readings.get(9).detected, POWER);
  near(readings.get(9).spot, 12 / Math.cos(radians(30)), 1e-9);
});

test('two lasers add their powers on one detector', () => {
  const parts = [laser({ power: 3 }), laser({ id: 2, y: 20, power: 4, axis: 90 }), meter()];
  near(detected(parts), 7);
});

test('Malus law: a polarizer passes cos² of the angle to the polarization', () => {
  for (const axis of [0, 15, 30, 45, 60, 75, 90]) {
    const result = trace([laser(), { id: 2, type: 'polarizer', x: 0, y: 0, angle: 0, axis }, meter()]);
    const expected = POWER * Math.cos(radians(axis)) ** 2;
    near(result.readings.get(9).detected, expected);
    near(result.absorbed, POWER - expected);
  }
  near(
    detected([
      laser({ axis: 20 }),
      { id: 2, type: 'polarizer', x: 0, y: 0, angle: 0, axis: 65 },
      meter(),
    ]),
    POWER / 2,
  );
});

test('a polarizer between crossed polarizers lets a quarter through', () => {
  const polarizer = (id, x, axis) => ({ id, type: 'polarizer', x, y: 0, angle: 0, axis });
  const crossed = trace([laser(), polarizer(2, -100, 0), polarizer(3, 100, 90), meter()]);
  assert.deepEqual(crossed.readings.get(9), { incident: 0, detected: 0, spot: 0 });
  near(crossed.absorbed, POWER);
  near(
    detected([laser(), polarizer(2, -100, 0), polarizer(4, 0, 45), polarizer(3, 100, 90), meter()]),
    POWER / 4,
  );
});

test('a polarizer turned to face the beam shows its axis mirrored', () => {
  const polarizer = (angle) => ({ id: 2, type: 'polarizer', x: 0, y: 0, angle, axis: 30 });
  near(detected([laser({ axis: 30 }), polarizer(0), meter()]), POWER);
  near(detected([laser({ axis: 30 }), polarizer(180), meter()]), POWER * Math.cos(radians(60)) ** 2);
});

test('a half-wave plate turns linear polarization by twice its axis angle', () => {
  for (const axis of [0, 10, 22.5, 45, 70]) {
    const parts = [
      laser(),
      { id: 2, type: 'half', x: -100, y: 0, angle: 0, axis },
      { id: 3, type: 'polarizer', x: 100, y: 0, angle: 0, axis: 0 },
      meter(),
    ];
    near(detected(parts), POWER * Math.cos(radians(2 * axis)) ** 2);
  }
});

test('a quarter-wave plate at 45° makes circular light', () => {
  for (const axis of [0, 30, 90, 135]) {
    const parts = [
      laser(),
      { id: 2, type: 'quarter', x: -100, y: 0, angle: 0, axis: 45 },
      { id: 3, type: 'polarizer', x: 100, y: 0, angle: 0, axis },
      meter(),
    ];
    near(detected(parts), POWER / 2);
  }
});

test('two quarter-wave plates add to a half-wave plate or cancel', () => {
  const pair = (second) => [
    laser(),
    { id: 2, type: 'quarter', x: -100, y: 0, angle: 0, axis: 45 },
    { id: 3, type: 'quarter', x: 0, y: 0, angle: 0, axis: second },
    { id: 4, type: 'polarizer', x: 100, y: 0, angle: 0, axis: 0 },
    meter(),
  ];
  near(detected(pair(45)), 0);
  near(detected(pair(135)), POWER);
});

test('a quarter-wave plate passed twice off a mirror sends the return out of a PBS', () => {
  const parts = [
    laser(),
    { id: 2, type: 'pbs', x: -200, y: 0, angle: 135 },
    { id: 3, type: 'quarter', x: 0, y: 0, angle: 0, axis: 45 },
    { id: 4, type: 'mirror', x: 200, y: 0, angle: 180 },
    meter({ x: -200, y: -150, angle: 90 }),
  ];
  const isolated = trace(parts);
  near(isolated.readings.get(9).detected, POWER);
  near(isolated.readings.get(1).incident, 0);

  const open = trace(parts.filter((part) => part.type !== 'quarter'));
  near(open.readings.get(9).detected, 0);
  near(open.readings.get(1).incident, POWER);
  near(open.absorbed, POWER);
});

test('a fold mirror reverses the handedness of circular light', () => {
  const parts = (analyzer) => [
    laser(),
    { id: 2, type: 'quarter', x: -200, y: 0, angle: 0, axis: 45 },
    { id: 3, type: 'mirror', x: 0, y: 0, angle: 135 },
    { id: 4, type: 'quarter', x: 0, y: 80, angle: 90, axis: 45 },
    { id: 5, type: 'polarizer', x: 0, y: 140, angle: 90, axis: analyzer },
    meter({ x: 0, y: 200, angle: 270 }),
  ];
  near(detected(parts(0)), POWER);
  near(detected(parts(90)), 0);
});

test('a mirror reflects specularly from its face and absorbs from its back', () => {
  const fold = (angle) =>
    trace([laser(), { id: 2, type: 'mirror', x: 0, y: 0, angle }, meter({ x: 0, y: 200, angle: 270 })]);
  const front = fold(135);
  near(front.readings.get(9).detected, POWER);
  near(front.readings.get(9).spot, 10);
  near(fold(-45).absorbed, POWER);

  const skew = trace([laser({ width: 0 }), { id: 2, type: 'mirror', x: 0, y: 0, angle: 160 }]);
  const outgoing = skew.segments.find((segment) => Math.abs(segment.x1) < 1e-9);
  near(outgoing.x2, 255 / Math.tan(radians(140)), 1e-9);
  near(outgoing.y2, 255, 1e-9);
  near(skew.escaped, POWER);
});

test('mirror tip changes the face intersection and doubles the return angle at normal incidence', () => {
  for (const tip of [-1, 1]) {
    const mirror = { id: 2, type: 'mirror', x: 0, y: 0, height: 80, angle: 180, tip };
    const { segments } = trace([laser({ width: 0, height: 76 }), mirror]);
    const [incident, reflected] = segments;
    near(incident.x2, -4 * Math.tan(radians(tip)));
    near(reflected.x1, incident.x2);
    near(reflected.height, incident.height2);
    near(reflected.height2, 76 + (reflected.x1 - reflected.x2) * Math.tan(radians(2 * tip)));
  }
});

test('mirror tilt steers across a detector and tip steers vertically through a lens', () => {
  const mirror = { id: 2, type: 'mirror', x: 0, y: 0, angle: 135 };
  const detector = meter({ x: 0, y: 200, angle: -90, clearDiameter: 8 });
  const parts = [laser({ width: 0 }), mirror, detector];
  near(detected(parts), POWER);
  mirror.tilt = 1;
  const tilted = trace(parts);
  near(tilted.segments[1].x2, -200 * Math.tan(radians(2)));
  near(tilted.readings.get(9).detected, 0);
  near(tilted.absorbed, POWER);

  mirror.tilt = 0;
  mirror.tip = 1;
  const tipped = trace(parts);
  const rise = 100 * Math.SQRT2 * Math.tan(radians(1));
  near(tipped.segments[1].height2, 76 + 2 * rise);
  near(tipped.readings.get(9).detected, 0);
  const focused = trace([...parts, { id: 3, type: 'lens', x: 0, y: 100, angle: 90, focal: 100 }]);
  near(focused.segments[2].height, 76 + rise);
  near(focused.segments[2].height2, 76 + rise);
  near(focused.readings.get(9).detected, POWER);
});

test('a laser absorbs light returned to its face', () => {
  const result = trace([laser(), { id: 2, type: 'mirror', x: 0, y: 0, angle: 180 }]);
  near(result.readings.get(1).incident, POWER);
  near(result.readings.get(1).spot, 10);
  near(result.absorbed, POWER);
  near(result.escaped, 0);
});

test('a splitter divides power by its reflectance', () => {
  for (const reflectance of [0, 30, 50, 100]) {
    const result = trace([
      laser(),
      { id: 2, type: 'splitter', x: 0, y: 0, angle: 135, reflectance },
      meter(),
      meter({ id: 8, x: 0, y: 200, angle: 270 }),
    ]);
    near(result.readings.get(9).detected, (POWER * (100 - reflectance)) / 100);
    near(result.readings.get(8).detected, (POWER * reflectance) / 100);
    near(result.absorbed, 0);
    const reflected = result.segments.filter((segment) => segment.y2 > 100);
    for (const segment of reflected) near(segment.brightness, (POWER * reflectance) / 100);
  }
});

test('a PBS transmits P and reflects S', () => {
  for (const axis of [0, 30, 45, 90]) {
    const result = trace([
      laser({ axis }),
      { id: 2, type: 'pbs', x: 0, y: 0, angle: 135 },
      meter(),
      meter({ id: 8, x: 0, y: 200, angle: 270 }),
    ]);
    near(result.readings.get(9).detected, POWER * Math.cos(radians(axis)) ** 2);
    near(result.readings.get(8).detected, POWER * Math.sin(radians(axis)) ** 2);
  }
});

test('a Michelson without interference returns half the power to each port', () => {
  const result = trace([
    laser(),
    { id: 2, type: 'splitter', x: 0, y: 0, angle: 135, reflectance: 50 },
    { id: 3, type: 'mirror', x: 200, y: 0, angle: 180 },
    { id: 4, type: 'mirror', x: 0, y: 200, angle: 270 },
    meter({ x: 0, y: -200, angle: 90 }),
  ]);
  near(result.readings.get(9).detected, POWER / 2);
  near(result.readings.get(1).incident, POWER / 2);
  near(ledger(result), POWER);
});

test('a positive lens focuses a collimated beam at its focal length', () => {
  const spot = (x) =>
    trace([
      laser({ width: 20 }),
      { id: 2, type: 'lens', x: 0, y: 0, angle: 0, focal: 100 },
      meter({ x }),
    ]).readings.get(9).spot;
  near(spot(100), 0, 1e-9);
  near(spot(50), 10, 1e-9);
  near(spot(150), 10, 1e-9);
  near(spot(300), 40, 1e-9);
});

test('a lens works the same from either side', () => {
  const parts = [
    laser({ width: 20 }),
    { id: 2, type: 'lens', x: 0, y: 0, angle: 180, focal: 100 },
    meter({ x: 100 }),
  ];
  near(trace(parts).readings.get(9).spot, 0, 1e-9);
});

test('a negative lens spreads the beam from a virtual focus', () => {
  const parts = [
    laser({ width: 10 }),
    { id: 2, type: 'lens', x: 0, y: 0, angle: 0, focal: -100 },
    meter({ x: 300 }),
  ];
  near(trace(parts).readings.get(9).spot, 40, 1e-9);
});

test('a tilted collimated beam focuses at focal length × tan(tilt) off axis', () => {
  const tilt = radians(10);
  const result = trace([
    laser({ x: -200 * Math.cos(tilt), y: -200 * Math.sin(tilt), angle: 10, width: 20 }),
    { id: 2, type: 'lens', x: 0, y: 0, angle: 0, focal: 100 },
    { id: 3, type: 'iris', x: 100, y: 100 * Math.tan(tilt), angle: 0, opening: 0.01 },
    meter({ x: 150, y: 150 * Math.tan(tilt) }),
  ]);
  near(result.readings.get(9).detected, POWER);
  near(result.readings.get(3).spot, 0, 1e-9);
});

test('two lenses a focal sum apart expand the beam by the focal ratio', () => {
  const expander = (first, gap, x) => [
    laser({ width: 10 }),
    { id: 2, type: 'lens', x: 0, y: 0, angle: 0, focal: first },
    { id: 3, type: 'lens', x: gap, y: 0, angle: 0, focal: 150 },
    meter({ x }),
  ];
  for (const x of [250, 450]) {
    near(trace(expander(50, 200, x)).readings.get(9).spot, 30, 1e-9);
    near(trace(expander(-50, 100, x)).readings.get(9).spot, 30, 1e-9);
  }
});

test('an iris passes the fraction of the beam inside its opening', () => {
  const result = trace([
    laser({ width: 20 }),
    { id: 2, type: 'iris', x: 0, y: 0, angle: 0, opening: 10 },
    meter(),
  ]);
  near(result.readings.get(9).detected, POWER / 2, CLIPPING);
  near(result.readings.get(9).spot, 10, 0.05);
  near(result.readings.get(2).incident, POWER);
  near(result.readings.get(2).spot, 20);
  near(result.absorbed, POWER / 2, CLIPPING);
  near(ledger(result), POWER);
});

test('the 60 mm aperture passes, the mount to 70 mm absorbs, and the rest misses', () => {
  const result = trace([
    laser({ y: 30, width: 20 }),
    { id: 2, type: 'lens', x: 0, y: 0, angle: 0, focal: Infinity },
    meter(),
  ]);
  near(result.readings.get(9).detected, POWER / 2, CLIPPING);
  near(result.absorbed, POWER / 4, CLIPPING);
  near(result.escaped, POWER / 4, CLIPPING);
  near(result.readings.get(2).incident, (POWER * 3) / 4, CLIPPING);
  near(result.readings.get(2).spot, 15, 0.05);
  near(ledger(result), POWER);
});

test('a stop blocks the beam', () => {
  const result = trace([laser(), { id: 2, type: 'stop', x: 0, y: 0, angle: 37 }, meter()]);
  near(result.readings.get(2).incident, POWER);
  near(result.readings.get(9).incident, 0);
  near(result.absorbed, POWER);
});

test('a cavity of two 50% splitters sums its bounces incoherently', () => {
  const result = trace([
    laser(),
    { id: 2, type: 'splitter', x: 0, y: 0, angle: 0, reflectance: 50 },
    { id: 3, type: 'splitter', x: 100, y: 0, angle: 0, reflectance: 50 },
    meter(),
  ]);
  near(result.readings.get(9).detected, POWER / 3, 1e-6);
  near(result.readings.get(1).incident, (POWER * 2) / 3, 1e-6);
  near(ledger(result), POWER);
  for (const segment of result.segments)
    assert.ok(segment.brightness > 0 && segment.brightness <= POWER);
});

test('a high-finesse cavity stops at the trace limit and reports the residue', () => {
  const result = trace([
    laser(),
    { id: 2, type: 'splitter', x: 0, y: 0, angle: 0, reflectance: 99.9 },
    { id: 3, type: 'splitter', x: 100, y: 0, angle: 0, reflectance: 99.9 },
    meter(),
  ]);
  const rays = trace([laser()]).segments.length;
  assert.ok(result.segments.length <= 500 * rays);
  assert.ok(result.truncated > 0);
  assert.ok(result.readings.get(9).detected > 0);
  near(ledger(result), POWER);
});

test('the ledger closes on a layout that uses every part type', () => {
  const result = trace([
    laser({ axis: 35, width: 40 }),
    laser({ id: 20, x: -300, y: -200, angle: 60, power: 2.5, axis: 80, width: 25 }),
    { id: 2, type: 'half', x: -350, y: 0, angle: 0, axis: 12 },
    { id: 3, type: 'iris', x: -300, y: 0, angle: 5, opening: 22 },
    { id: 4, type: 'lens', x: -250, y: 0, angle: 0, focal: 300 },
    { id: 5, type: 'pbs', x: -150, y: 0, angle: 135 },
    { id: 6, type: 'quarter', x: -50, y: 0, angle: 0, axis: 30 },
    { id: 7, type: 'splitter', x: 50, y: 0, angle: 120, reflectance: 40 },
    { id: 8, type: 'mirror', x: 250, y: 0, angle: 170 },
    { id: 10, type: 'polarizer', x: -150, y: 120, angle: 90, axis: 50 },
    { id: 11, type: 'lens', x: -150, y: 180, angle: 80, focal: -120 },
    { id: 12, type: 'stop', x: 100, y: -150, angle: 90 },
    meter({ x: -150, y: 240, angle: 270 }),
    meter({ id: 13, x: 150, y: 200, angle: 250 }),
  ]);
  near(ledger(result), POWER + 2.5);
  assert.ok(result.readings.get(9).detected > 0);
});
