import { test } from 'node:test';
import assert from 'node:assert/strict';
import { example, makePart, mountedInterferometer, validLayout } from '../src/bench/layout.js';
import { kit, stack, opticalLayout, beamHeight } from '../src/bench/mounts.js';
import { trace } from '../src/physics.js';

function check(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' ≠ ' + expected);
}

test('each fitted assembly seats the optic at beam height within the post travel', () => {
  for (const code of ['KM100', 'LMR05/M', 'LMR18/M', 'LMR1/M', 'LMR1.5/M', 'LMR2/M']) {
    const cad = kit(code);
    const { center, opening, maxDepth } = stack(cad);
    check(center, beamHeight);
    assert.ok(opening > 0 && cad.depth >= 10 && cad.depth <= maxDepth);
  }
});

test('the mounted interferometer preserves both output ports and the phase response after reload', () => {
  const layout = JSON.parse(JSON.stringify(mountedInterferometer()));
  assert.ok(validLayout(layout));
  assert.equal(layout.filter((p) => p.cad).length, 5);
  for (const phase of [0, 45, 90, 180]) {
    layout.find((p) => p.type === 'phase').phase = phase;
    const { readings, absorbed } = trace(opticalLayout(layout));
    const power = Math.cos((phase * Math.PI) / 360) ** 2;
    check(readings.get(7).detected, power);
    check(readings.get(8).detected, 1 - power);
    check(absorbed, 0);
  }
});

test('a displaced LMR aperture clips the beam at the chord through the beam plane', () => {
  const layout = example('Thin lens');
  layout[0].width = 24;
  layout[1].cad = kit('LMR1/M');
  const radius = 22.9108 / 2;
  for (const offset of [0, 5, 9]) {
    layout[1].cad.depth = 16.098 + offset;
    const result = trace(opticalLayout(layout));
    const fraction = Math.sqrt(radius ** 2 - offset ** 2) / 12;
    check(result.readings.get(3).detected, fraction, 0.001);
    check(result.absorbed, 1 - fraction, 0.001);
  }
});

test('a free CAD model and an M4 part on a holder round trip without becoming optical elements', () => {
  const layout = [
    makePart(1, 'hardware', 0, 0, { cad: { codes: ['arbitrary/model'], face: 4 } }),
    makePart(2, 'hardware', 100, 0, {
      cad: { codes: ['PH40/M', 'TR30/M', 'KCB1/M'], tap: { type: 'M4', index: 7, side: -1 } },
    }),
  ];
  assert.ok(validLayout(JSON.parse(JSON.stringify(layout))));
  assert.deepEqual(opticalLayout(layout), []);
  layout[1].cad.tap.type = '8-32';
  assert.ok(!validLayout(layout));
});

test('thread, stage center and post insertion are enforced on the breadboard', () => {
  const cad = { codes: ['PH40/M', 'TR30/M', 'MS1/M', 'LMR1/M'], depth: 20 };
  const lens = makePart(1, 'lens', 0, 0, { cad });
  assert.ok(validLayout([lens]));
  check(stack(cad).center, 40 + 30 - 20 + 15.24 + 22.098);
  for (const depth of [9, 28, NaN]) assert.ok(!validLayout([{ ...lens, cad: { ...cad, depth } }]));
  for (const codes of [
    [],
    ['TR2', 'LMR1/M'],
    ['TR30/M', 'LMR1'],
    ['PH40/M', 'LMR1/M'],
    ['TR30/M', 'KM100'],
    ['unknown'],
  ]) {
    assert.ok(!validLayout([{ ...lens, cad: { codes } }]));
  }
  assert.ok(!validLayout([makePart(2, 'hardware', 0, 0)]));
});
