import { trace } from '../src/physics.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examples, example, fits, makePart, parts, validLayout } from '../src/bench/layout.js';

test('all examples and catalog parts fit and can round trip', () => {
  for (const name of Object.keys(examples)) {
    const layout = example(name);
    assert(validLayout(JSON.parse(JSON.stringify(layout))), name);
  }
  for (const type of Object.keys(parts)) assert(validLayout([makePart(1, type, 0, 0)]), type);
});

test('mount footprints and edge limits apply to moves and insertions', () => {
  const layout = [makePart(1, 'lens', 0, 0)];
  assert(fits(layout, makePart(2, 'mirror', 75, 0)));
  assert(!fits(layout, makePart(2, 'mirror', 50, 50)));
  assert(!fits(layout, makePart(2, 'mirror', 0, 201)));
  assert(fits(layout, makePart(1, 'lens', 1, 1)));
});

test('reject malformed saved parts before sending anything to the solver', () => {
  const lens = makePart(1, 'lens', 0, 0);
  for (const p of [
    null,
    {},
    { type: 'toString' },
    { ...lens, focal: 0 },
    { ...lens, focal: '200' },
    { ...lens, x: Infinity },
    { ...lens, x: 0.5 },
  ]) {
    assert(!validLayout([p]));
  }
  assert(!validLayout([lens, lens]));
  assert(validLayout([{ ...lens, focal: -100 }]));
});

test('example detectors have the expected power and illuminated width', () => {
  const expected = {
    'Split & focus': [
      [0.5, 0],
      [0.25, 30],
    ],
    // The lens focuses on a mounted DET36A2 sensor, 10.7 mm ahead of this bare detector.
    'Thin lens': [[1, (50 * 10.7) / 339.3]],
    'Crossed polarizers': [[0, 0]],
    'Quarter-wave plate': [
      [0.5, 30],
      [0.5, 30],
    ],
    'Double pass': [[1, 30]],
  };
  for (const [name, readings] of Object.entries(expected)) {
    const layout = example(name);
    const result = trace(layout);
    const meters = layout.filter((p) => p.type === 'detector');
    assert.equal(meters.length, readings.length);
    for (const [i, [power, width]] of readings.entries()) {
      const { detected, spot } = result.readings.get(meters[i].id);
      assert(Math.abs(detected - power) < 1e-9, name + ' power');
      assert(Math.abs(spot - width) < 1e-9, name + ' width');
    }
  }
});
