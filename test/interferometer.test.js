import { test } from 'node:test';
import assert from 'node:assert/strict';
import { example, makePart, validLayout } from '../src/bench/layout.js';
import { trace } from '../src/physics.js';

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
}

function outputs(layout, first, second, absorbed = 0) {
  const result = trace(layout);
  const meters = layout.filter((p) => p.type === 'detector');
  for (const [i, p] of meters.entries()) {
    near(result.readings.get(p.id).detected, [first, second][i]);
  }
  near(result.absorbed, absorbed);
  near(result.escaped + result.truncated, 0);
  return result;
}

test('Mach–Zehnder transfers power between outputs with the relative phase of its arms', () => {
  const layout = example('Mach–Zehnder');
  const shifter = layout.find((p) => p.type === 'phase');
  for (const phase of [0, 30, 90, 180, 270, 360]) {
    shifter.phase = phase;
    const first = Math.cos((phase * Math.PI) / 360) ** 2;
    const { segments } = outputs(layout, first, 1 - first);
    if (phase === 180) assert.ok(!segments.some((s) => s.x2 > 400));
  }
  outputs(layout.filter((p) => p !== shifter).reverse(), 0, 1);
});

test('a stop in either arm removes interference and leaves half the source power', () => {
  for (const y of [-125, 75]) {
    const layout = example('Mach–Zehnder');
    layout.push(makePart(9, 'stop', -125, y));
    assert.ok(validLayout(layout));
    layout.find((p) => p.type === 'phase').phase = 180;
    outputs(layout, 0.25, 0.25, 0.5);
  }
});

test('orthogonal polarization prevents interference even at zero phase delay', () => {
  const layout = example('Mach–Zehnder').filter((p) => p.type !== 'phase');
  layout.push(makePart(9, 'half', 0, 75));
  outputs(layout, 0.5, 0.5);
});

test('unbalanced splitters conserve energy on recombination', () => {
  const layout = example('Mach–Zehnder');
  for (const p of layout) {
    if (p.type === 'phase') p.phase = 0;
    if (p.type === 'splitter') p.reflectance = 20;
  }
  outputs(layout, 0.64, 0.36);
});

test('Michelson mirror displacement changes the path twice, with the other port returning to the laser', () => {
  const layout = example('Michelson');
  const laser = layout[0],
    mirror = layout[2];
  for (const wavelength of [500, 632.8]) {
    laser.wavelength = wavelength;
    for (const piston of [0, wavelength / 8, wavelength / 4, wavelength / 2]) {
      mirror.piston = piston;
      const bright = Math.cos((2 * Math.PI * piston) / wavelength) ** 2;
      const result = outputs(layout, bright, 0, 1 - bright);
      near(result.readings.get(laser.id).incident, 1 - bright);
    }
  }
});

test('geometric arm length and double passage through a phase shifter affect the Michelson signal', () => {
  const layout = example('Michelson');
  layout[0].wavelength = 640;
  layout[2].x += 1;
  outputs(layout, 1, 0);
  layout.push(makePart(6, 'phase', 0, 0));
  outputs(layout, 0, 0, 1);
  layout[2].x += 0.00016;
  outputs(layout, 1, 0);
});

test('misaligned arms do not interfere just because they reach the same detector', () => {
  const layout = example('Mach–Zehnder');
  layout.find((p) => p.type === 'phase').phase = 0;
  layout[0].width = 10;
  layout[2].y += 14;
  outputs(layout, 0.5, 0.5);
});

test('the board rejects invalid wavelength, phase and mirror travel on load', () => {
  for (const [type, overrides] of [
    ['phase', { phase: 361 }],
    ['laser', { wavelength: 0 }],
    ['mirror', { piston: NaN }],
  ]) {
    assert.equal(validLayout([makePart(1, type, 0, 0, overrides)]), false);
  }
});

test('independent lasers entering opposite splitter ports add in power', () => {
  const layout = [
    makePart(1, 'laser', -200, 0),
    makePart(2, 'laser', 0, -200, { angle: 90 }),
    makePart(3, 'splitter', 0, 0),
    makePart(4, 'detector', 200, 0),
    makePart(5, 'detector', 0, 200, { angle: -90 }),
    makePart(6, 'phase', -100, 0),
  ];
  assert.ok(validLayout(layout));
  outputs(layout, 1, 1);
});

test('attenuation reduces fringe contrast according to field amplitude', () => {
  const layout = example('Mach–Zehnder');
  const shifter = layout.find((p) => p.type === 'phase');
  layout.push(makePart(9, 'splitter', 0, -125, { angle: 45, reflectance: 75 }));
  assert.ok(validLayout(layout));
  for (const phase of [0, 90, 180]) {
    shifter.phase = phase;
    const result = trace(layout);
    const contrast = 0.25 * Math.cos((phase * Math.PI) / 180);
    near(result.readings.get(7).detected, 0.3125 + contrast);
    near(result.readings.get(8).detected, 0.3125 - contrast);
    near(result.escaped, 0.375);
  }
});

test('a polarizer after recombination absorbs power from the combined field', () => {
  const layout = example('Mach–Zehnder');
  layout.push(makePart(9, 'polarizer', 300, 75, { axis: 60 }));
  assert.ok(validLayout(layout));
  const shifter = layout.find((p) => p.type === 'phase');
  shifter.phase = 0;
  outputs(layout, 0.25, 0, 0.75);
  shifter.phase = 180;
  outputs(layout, 0, 1, 0);
});
