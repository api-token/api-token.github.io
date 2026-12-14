import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateWaves } from '../src/waves.js';
import { disk, propagate } from '../src/fresnel.js';
import { frame } from '../src/exposure.js';
import { makePart, mountedExample } from '../src/bench/layout.js';
import { deckBounds, opticalLayout } from '../src/bench/mounts.js';

function near(value, expected, tolerance) {
  assert.ok(Math.abs(value - expected) < tolerance, `${value} vs ${expected} ± ${tolerance}`);
}

const bench = (name) => opticalLayout(mountedExample(name));
function measure(layout, size = 256) {
  const result = simulateWaves(layout, deckBounds, size);
  assert.equal(result.limited, false);
  for (const image of result.images.values()) {
    const integral = image.pixels.reduce((sum, x) => sum + x, 0) * (image.span / image.size) ** 2;
    near(integral, image.power, 1e-10);
  }
  return [...result.images.values()];
}

test('free space conserves power and a flat phase plate does not change the envelope', () => {
  const a = disk(128, 8, 0.000633),
    b = disk(128, 8, 0.000633);
  propagate(a, 500);
  propagate(b, 120);
  propagate(b, 380);
  near(
    a.data.reduce((sum, x) => sum + x * x, 0),
    1,
    1e-11,
  );
  for (let i = 0; i < a.data.length; i++) near(a.data[i], b.data[i], 1e-12);
});

test('a circular iris clips area, including vertical offsets and light outside the mount', () => {
  const source = makePart(1, 'laser', -200, 0, { width: 10 });
  const iris = makePart(2, 'iris', -190, 0, { opening: 5 });
  const detector = makePart(3, 'detector', 200, 0);
  const power = () => measure([source, iris, detector])[0].power;
  near(power(), 0.25, 0.003);
  iris.opening = 0;
  near(power(), 0, 1e-10);
  iris.height = 116;
  near(power(), 1, 0.002);
  detector.angle = 0;
  near(power(), 0, 1e-10);
});

test('a transverse detector offset moves the spot in both coordinates without changing its power', () => {
  const source = makePart(1, 'laser', -200, 0, { width: 6, height: 79 });
  const detector = makePart(2, 'detector', 200, 4, { height: 76 });
  const [m] = measure([source, detector]);
  let x = 0,
    y = 0;
  for (const [i, p] of m.pixels.entries()) {
    x += p * ((i % m.size) - (m.size - 1) / 2);
    y += p * ((m.size - 1) / 2 - Math.floor(i / m.size));
  }
  near(m.x + (x * (m.span / m.size) ** 3) / m.power, 4, 0.01);
  near(m.y + (y * (m.span / m.size) ** 3) / m.power, 3, 0.01);
  near(m.power, 1, 1e-9);
});

test('circular pupil gives the Airy peak, half maximum and first ring at the focal plane', () => {
  const layout = bench('Thin lens');
  for (const wavelength of [450, 632.8]) {
    layout[0].wavelength = wavelength;
    const [m] = measure(layout);
    const lambdaF = wavelength * 1e-6 * layout[1].focal;
    const diameter = layout[0].width;
    near(m.power, 1, 0.002);
    near(m.peak / ((Math.PI * (diameter / 2) ** 2) / lambdaF ** 2), 1, 0.015);
    const center = (m.pixels.length - 1) / 2;
    const radial = (i) => m.pixels[center + i] / m.peak;
    const pitch = m.span / m.size;
    const half = 1 + (radial(1) - 0.5) / (radial(1) - radial(2));
    near((half * pitch * diameter) / lambdaF, 0.5145, 0.02);
    near(radial(5), 0.0175, 0.002);
    const crop = frame(m);
    assert.ok(crop.span < m.span / 2);
    assert.equal(crop.power, m.power);
    assert.equal(crop.peak, crop.pixels[(crop.pixels.length - 1) / 2]);
  }
});

test('phase, polarization and split ratios determine the two coherent outputs', () => {
  const layout = bench('Mach–Zehnder');
  for (const phase of [0, 60, 180]) {
    layout[3].phase = phase;
    const [one, two] = measure(layout);
    near(one.power, Math.cos((phase * Math.PI) / 360) ** 2, 0.002);
    near(one.power + two.power, 1, 0.002);
  }
  layout[3].phase = 0;
  layout[1].reflectance = layout[5].reflectance = 20;
  const [a, b] = measure(layout);
  near(a.power, 0.64, 0.002);
  near(b.power, 0.36, 0.002);
  layout[1].reflectance = layout[5].reflectance = 50;
  layout[3].type = 'half';
  layout[3].axis = 45;
  for (const m of measure(layout)) near(m.power, 0.5, 0.002);
  layout[3].type = 'stop';
  for (const m of measure(layout)) near(m.power, 0.25, 0.002);
});

test('one tilted arm produces spatial fringes with period lambda / sin(2 * tilt)', () => {
  const layout = bench('Interference fringes');
  const [a, b] = measure(layout, 512);
  const pitch = a.span / a.size;
  const period = (layout[0].wavelength * 1e-6) / Math.sin((2 * 0.012 * Math.PI) / 180);
  // Correlate with the expected carrier over five periods in the overlap.
  const center = (a.pixels.length - 1) / 2;
  let dc = 0,
    re = 0,
    im = 0;
  for (let j = -Math.floor((2.5 * period) / pitch); j <= (2.5 * period) / pitch; j++) {
    const p = a.pixels[center + j];
    dc += p;
    re += p * Math.cos((2 * Math.PI * j * pitch) / period);
    im += p * Math.sin((2 * Math.PI * j * pitch) / period);
  }
  near((2 * Math.hypot(re, im)) / dc, 1, 0.08);
  near(a.power + b.power, 1, 0.003);
});

test('Michelson round-trip phase, wave plates, independent lasers and dark inputs', () => {
  const layout = bench('Michelson');
  for (const [i, power] of [1, 0.5, 0].entries()) {
    layout[2].piston = (layout[0].wavelength * i) / 8;
    near(measure(layout)[0].power, power, 0.002);
  }
  near(measure(bench('Double pass'))[0].power, 1, 0.003);
  assert.equal(measure(bench('Crossed polarizers'))[0].peak, 0);
  const pair = [
    makePart(1, 'laser', -100, 0, { width: 8 }),
    makePart(2, 'laser', 0, -100, { angle: 90, width: 8 }),
    makePart(3, 'splitter', 0, 0),
    makePart(4, 'detector', 100, 0),
    makePart(5, 'phase', -50, 0),
  ];
  near(measure(pair)[0].power, 1, 0.001);
  pair[0].power = pair[1].power = 0;
  assert.equal(measure(pair)[0].power, 0);
});

test('near-field axial irradiance follows the Fresnel integral of a circular disk', () => {
  const laser = makePart(1, 'laser', -400, 0, { width: 2 });
  const detector = makePart(2, 'detector', 100, 0);
  for (const distance of [500, 800]) {
    detector.x = laser.x + distance;
    const [image] = measure([laser, detector], 512);
    const radius = laser.width / 2;
    const fresnel = radius ** 2 / (laser.wavelength * 1e-6 * distance);
    const axial = 4 * Math.sin((Math.PI * fresnel) / 2) ** 2;
    near(image.pixels[(image.pixels.length - 1) / 2] * Math.PI * radius ** 2, axial, 0.035);
    assert.equal(image.undersampled, false);
  }
});

test('a strongly defocused beam broadens on either side of focus, with conserved flux', () => {
  const laser = makePart(1, 'laser', -100, 0, { width: 10 });
  const lens = makePart(2, 'lens', 0, 0, { focal: 200 });
  const detector = makePart(3, 'detector', 200, 0);
  for (const distance of [100, 300]) {
    detector.x = distance;
    const [image] = measure([laser, lens, detector]);
    let inside = 0;
    const step = image.span / image.size;
    const radius = (Math.abs(1 - distance / lens.focal) * laser.width) / 2;
    for (let i = 0; i < image.pixels.length; i++) {
      const dx = (i % image.size) - (image.size - 1) / 2;
      const dy = Math.floor(i / image.size) - (image.size - 1) / 2;
      if (Math.hypot(dx, dy) * step <= radius) inside += image.pixels[i] * step ** 2;
    }
    assert.ok(inside > 0.95 && inside < 1);
    near(image.power, 1, 1e-8);
    assert.ok(image.peak < 0.2);
  }
});

test('warn on unresolved near-field structure and cap a closed mirror loop', () => {
  const laser = makePart(1, 'laser', -100, 0, { width: 10 });
  const detector = makePart(2, 'detector', 0, 0);
  assert.equal(simulateWaves([laser, detector], deckBounds, 128).undersampled, true);
  // Inject a small fraction into two facing mirrors.
  const loop = [
    laser,
    makePart(3, 'splitter', 0, 0, { angle: -45, reflectance: 1 }),
    makePart(4, 'mirror', 0, 150, { angle: -90 }),
    makePart(5, 'mirror', 0, -150, { angle: 90 }),
  ];
  assert.equal(simulateWaves(loop, deckBounds, 64).limited, true);
});

test('stage pitch steers the wave off the detector and roll rotates polarization', () => {
  const cad = { codes: ['TTR001/M', 'LMR1/M'] };
  const laser = makePart(1, 'laser', -225, 25, { width: 4, cad });
  const detector = makePart(2, 'detector', 225, -25, { cad });
  const power = () => measure(opticalLayout([laser, detector]))[0].power;
  near(power(), 1, 0.001);
  laser.cad = { ...cad, travel: [{ pitch: 2 }, null] };
  assert.ok(power() < 0.005);
  laser.cad = { ...cad, travel: [{ roll: 2 }, null] };
  const [source, sensor] = opticalLayout([laser, detector]);
  const analyzer = makePart(3, 'polarizer', 0, 0, { axis: 90, height: source.height });
  near(measure([source, analyzer, sensor])[0].power, Math.sin((2 * Math.PI) / 180) ** 2, 1e-6);
});

test('mirror tip moves the detector spot vertically by the reflected angle', () => {
  const laser = makePart(1, 'laser', -100, 0, { width: 4 });
  const mirror = makePart(2, 'mirror', 0, 0, { tip: 1 });
  const detector = makePart(3, 'detector', 0, 200, { angle: -90 });
  const [image] = measure([laser, mirror, detector]);
  const theta = Math.PI / 180;
  const expected = 200 * Math.SQRT2 * Math.tan(theta);
  let y = 0;
  for (const [i, p] of image.pixels.entries()) {
    y += p * ((image.size - 1) / 2 - Math.floor(i / image.size));
  }
  near(image.y + (y * (image.span / image.size) ** 3) / image.power, expected, 0.02);
  near(image.power, 1, 0.001);
});
