import assert from 'node:assert/strict';
import test from 'node:test';

import { analyze, glasses, indexAt, sag, validate } from '../src/design/optics.js';

const D_LINE = 587.5618;

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} is not within ${tolerance} of ${expected}`,
  );
}

const lens = (extra) => ({
  r1: 100,
  r2: -100,
  thickness: 5,
  diameter: 25,
  gap: 0,
  glass: 'N-BK7',
  ...extra,
});

// Plane side first, so rays stay parallel in the glass and only the sphere of radius R refracts.
const R = 50;
const planoConvex = lens({ r1: 0, r2: -R, thickness: 5, diameter: 40 });

// Closed-form trigonometry for that lens: the ray at height h meets the sphere at incidence
// asin(h / R) and leaves at asin(n h / R). Returns its height at distance z past the last vertex.
function planoConvexHeight(n, h, z) {
  const incidence = Math.asin(h / R);
  const refraction = Math.asin((n * h) / R);
  return h - (z - sag(-R, h)) * Math.tan(refraction - incidence);
}

function planoConvexRms(n, edge, z) {
  const steps = 200000;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const h = (edge * (i + 0.5)) / steps;
    sum += planoConvexHeight(n, h, z) ** 2 * h;
  }
  return Math.sqrt((2 * sum) / (steps * edge));
}

// Paraxial focus by chaining the single-surface conjugate equation n'/l' - n/l = (n' - n)/R.
function conjugate(surfaces) {
  let object = Infinity;
  let index = 1;
  let scale = 1;
  let image;
  for (const [radius, next, distance] of surfaces) {
    image = next / (index / object + (next - index) / radius);
    if (distance === undefined) break;
    object = image - distance;
    scale *= image / object;
    index = next;
  }
  return { bfl: image, efl: image * scale };
}

test('Sellmeier indices match catalogue values', () => {
  assert.deepEqual(Object.keys(glasses), ['N-BK7', 'N-F2', 'N-SF11', 'Fused silica']);
  near(indexAt('N-BK7', D_LINE), 1.5168, 2e-5);
  near(indexAt('N-BK7', 486.1327), 1.52238, 2e-5);
  near(indexAt('N-BK7', 656.2725), 1.51432, 2e-5);
  near(indexAt('N-BK7', 632.8), 1.51509, 2e-5);
  near(indexAt('N-F2', D_LINE), 1.62005, 2e-5);
  near(indexAt('N-SF11', D_LINE), 1.78472, 2e-5);
  near(indexAt('Fused silica', D_LINE), 1.45846, 2e-5);
  near(indexAt('Fused silica', 632.8), 1.45702, 2e-5);
  assert.throws(() => indexAt('Unobtainium', D_LINE), /Unknown glass/);
});

test('sag is signed like the radius', () => {
  near(sag(50, 30), 10, 1e-12);
  near(sag(-50, 30), -10, 1e-12);
  near(sag(13, 5), 1, 1e-12);
  assert.equal(sag(5, 5), 5);
  assert.equal(sag(0, 12), 0);
  assert.ok(Number.isNaN(sag(5, 6)));
});

test('validate accepts sound prescriptions', () => {
  assert.equal(validate([lens()]), null);
  assert.equal(validate([lens({ gap: -3 })]), null, 'the last gap is ignored');
  assert.equal(validate([lens({ r1: 5, r2: -5, thickness: 10, diameter: 10 })]), null, 'ball lens');
  assert.equal(
    validate([lens({ r2: -50, gap: 0 }), lens({ r1: -50, r2: -200 })]),
    null,
    'cemented surfaces touch everywhere',
  );
  assert.equal(
    validate([lens({ r2: -50, gap: 0 }), lens({ r1: 50 })]),
    null,
    'convex surfaces touch at the vertex only',
  );
});

test('validate explains invalid geometry', () => {
  assert.match(validate([]), /at least one/);
  assert.match(validate('lens'), /at least one/);
  assert.match(validate([lens({ r1: NaN })]), /Element 1: r1 must be a finite number/);
  assert.match(validate([lens({ gap: undefined }), lens()]), /Element 1: gap must be a finite/);
  assert.match(validate([lens({ glass: 'BK7' })]), /unknown glass "BK7"/);
  assert.match(validate([lens({ thickness: 0 })]), /thickness must be greater than zero/);
  assert.match(validate([lens({ diameter: 0 })]), /diameter must be greater than zero/);
  assert.match(validate([lens({ gap: -1 }), lens()]), /Element 1: gap must be zero or greater/);
  assert.match(validate([lens({ r1: 10 })]), /front radius 10 mm cannot span a 25 mm diameter/);
  assert.match(
    validate([lens({ r1: 20, r2: -20, thickness: 2 })]),
    /Element 1: front and back surfaces cross/,
  );
  assert.match(
    validate([lens({ r2: -50, gap: 0 }), lens({ r1: -30, r2: -200 })]),
    new RegExp(
      `Elements 1 and 2 overlap by ${+(sag(-50, 12.5) - sag(-30, 12.5)).toFixed(3)} mm at the rim`,
    ),
  );
  assert.match(
    validate([lens({ r2: 0, gap: 1 }), lens({ r1: -20, r2: -200 })]),
    /Elements 1 and 2 overlap/,
    'a positive gap can still be too small at the rim',
  );
  assert.throws(() => analyze([lens({ thickness: -1 })], { aperture: 5, wavelength: 550 }), {
    name: 'RangeError',
    message: /thickness must be greater than zero/,
  });
});

test('paraxial focal lengths match the thick lens formula', () => {
  const [r1, r2, thickness] = [80, -120, 6];
  const n = indexAt('N-SF11', 532);
  const efl = 1 / ((n - 1) * (1 / r1 - 1 / r2 + ((n - 1) * thickness) / (n * r1 * r2)));
  const bfl = efl * (1 - ((n - 1) * thickness) / (n * r1));
  const result = analyze([lens({ r1, r2, thickness, glass: 'N-SF11' })], {
    aperture: 2,
    wavelength: 532,
  });
  near(result.efl, efl, 1e-9);
  near(result.bfl, bfl, 1e-9);
  assert.equal(result.length, thickness);
});

test('a ball lens focuses at nD / 4(n - 1)', () => {
  const n = indexAt('Fused silica', 632.8);
  const result = analyze([lens({ r1: 5, r2: -5, thickness: 10, diameter: 10, glass: 'Fused silica' })], {
    aperture: 1,
    wavelength: 632.8,
  });
  near(result.efl, (n * 10) / (4 * (n - 1)), 1e-9);
  near(result.bfl, (n * 10) / (4 * (n - 1)) - 5, 1e-9);
});

test('a diverging lens has a negative focal length and no forward focus', () => {
  const n = indexAt('N-BK7', D_LINE);
  const result = analyze([lens({ r1: -60, r2: 60, thickness: 3 })], {
    aperture: 10,
    wavelength: D_LINE,
    sensor: null,
  });
  near(result.efl, 1 / ((n - 1) * (-1 / 60 - 1 / 60 - ((n - 1) * 3) / (n * 3600))), 1e-9);
  assert.ok(result.efl < 0 && result.bfl < 0);
  assert.equal(result.bestFocus, null);
  assert.equal(result.throughput, 1);
  const end = result.rays.at(-1).points.at(-1);
  assert.ok(end[0] > result.length, 'rays still reach a plane beyond the lens');
  assert.ok(end[1] > 5, 'and they diverge on the way');
  assert.ok(result.rms > 5 / Math.SQRT2);
});

test('a window has no focus and leaves the beam untouched', () => {
  const result = analyze([lens({ r1: 0, r2: 0, thickness: 4 })], {
    aperture: 12,
    wavelength: 550,
    sensor: 30,
  });
  assert.equal(result.efl, null);
  assert.equal(result.bfl, null);
  assert.equal(result.bestFocus, null);
  near(result.rms, 6 / Math.SQRT2, 1e-5);
  assert.equal(result.throughput, 1);
  assert.equal(result.rays.length, 11);
  result.rays.forEach((ray, i) => {
    assert.equal(ray.blocked, false);
    assert.equal(ray.points.length, 4);
    assert.ok(ray.points[0][0] < 0, 'starts before the first optic');
    assert.deepEqual(
      ray.points.slice(1).map(([x]) => x),
      [0, 4, 34],
    );
    for (const [, y] of ray.points) near(y, (6 * i) / 10, 1e-12);
  });
});

test('the marginal ray obeys exact Snell refraction', () => {
  const n = indexAt('N-BK7', D_LINE);
  const result = analyze([planoConvex], { aperture: 40, wavelength: D_LINE, sensor: 60 });
  near(result.efl, R / (n - 1), 1e-9);
  near(result.bfl, R / (n - 1), 1e-9);
  for (const ray of result.rays.slice(1)) {
    const [[x1, y1], [x2, y2]] = ray.points.slice(-2);
    const h = ray.points[0][1];
    near(x1 - 5, sag(-R, h), 1e-12);
    near(y1, h, 1e-12);
    const crossing = x1 - (y1 * (x2 - x1)) / (y2 - y1) - 5;
    const incidence = Math.asin(h / R);
    const refraction = Math.asin((n * h) / R);
    near(crossing, (R * Math.sin(refraction)) / Math.sin(refraction - incidence) - R, 1e-9);
    near(y2, planoConvexHeight(n, h, 60), 1e-9);
  }
  near(result.rays.at(-1).points[0][1], 20, 0);
});

test('rms spot radius and best focus match an independent integration', () => {
  const n = indexAt('N-BK7', D_LINE);
  const paraxialFocus = R / (n - 1);
  const atParaxial = analyze([planoConvex], { aperture: 40, wavelength: D_LINE, sensor: paraxialFocus });
  near(atParaxial.rms, planoConvexRms(n, 20, paraxialFocus), 1e-5);

  let low = 0;
  let high = paraxialFocus;
  for (let i = 0; i < 60; i++) {
    const a = low + (high - low) / 3;
    const b = high - (high - low) / 3;
    if (planoConvexRms(n, 20, a) < planoConvexRms(n, 20, b)) high = b;
    else low = a;
  }
  const auto = analyze([planoConvex], { aperture: 40, wavelength: D_LINE, sensor: null });
  near(auto.bestFocus, (low + high) / 2, 1e-3);
  assert.ok(auto.bestFocus < paraxialFocus, 'spherical aberration pulls best focus inward');
  near(auto.rms, planoConvexRms(n, 20, auto.bestFocus), 1e-5);
  assert.ok(auto.rms < atParaxial.rms);
  near(auto.rays[0].points.at(-1)[0], auto.length + auto.bestFocus, 1e-12);
  for (const offset of [-0.05, 0.05]) {
    const moved = analyze([planoConvex], {
      aperture: 40,
      wavelength: D_LINE,
      sensor: auto.bestFocus + offset,
    });
    assert.ok(moved.rms > auto.rms);
  }
});

test('a beam wider than the lens is vignetted', () => {
  const result = analyze([lens({ diameter: 10 })], { aperture: 20, wavelength: 550 });
  assert.equal(result.throughput, 0.25);
  assert.deepEqual(
    result.rays.map((ray) => ray.blocked),
    [false, false, false, false, false, false, true, true, true, true, true],
  );
  const stopped = result.rays.at(-1).points;
  assert.equal(stopped.length, 2);
  near(stopped[1][0], sag(100, 5), 1e-12);
  assert.equal(stopped[1][1], 10);
});

test('total internal reflection removes the outer zone', () => {
  const n = indexAt('N-BK7', D_LINE);
  const result = analyze([lens({ r1: 0, r2: -10, thickness: 6, diameter: 18 })], {
    aperture: 18,
    wavelength: D_LINE,
    sensor: 5,
  });
  near(result.throughput, (10 / (n * 9)) ** 2, 1 / 1024);
  for (const ray of result.rays) {
    const h = ray.points[0][1];
    assert.equal(ray.blocked, h > 10 / n);
    assert.equal(ray.points.length, ray.blocked ? 3 : 4);
    if (ray.blocked) near(ray.points.at(-1)[0], 6 + sag(-10, h), 1e-12);
  }
});

test('a cemented doublet matches surface-by-surface conjugates', () => {
  const wavelength = 546.1;
  const crown = indexAt('N-BK7', wavelength);
  const flint = indexAt('N-SF11', wavelength);
  const doublet = [
    lens({ r1: 62.8, r2: -45.7, thickness: 4, diameter: 25.4, gap: 0 }),
    lens({ r1: -45.7, r2: -128.2, thickness: 2.5, diameter: 25.4, glass: 'N-SF11' }),
  ];
  assert.equal(validate(doublet), null);
  const expected = conjugate([
    [62.8, crown, 4],
    [-45.7, flint, 2.5],
    [-128.2, 1],
  ]);
  const result = analyze(doublet, { aperture: 20, wavelength });
  near(result.efl, expected.efl, 1e-9);
  near(result.bfl, expected.bfl, 1e-9);
  assert.equal(result.length, 6.5);
  assert.equal(result.throughput, 1);
  for (const ray of result.rays) {
    assert.equal(ray.points.length, 6);
    // The cemented interface is hit twice, once per element.
    near(ray.points[3][0], ray.points[2][0], 1e-12);
    near(ray.points[3][1], ray.points[2][1], 1e-12);
  }

  const spaced = analyze([{ ...doublet[0], gap: 3 }, doublet[1]], { aperture: 20, wavelength });
  const spacedExpected = conjugate([
    [62.8, crown, 4],
    [-45.7, 1, 3],
    [-45.7, flint, 2.5],
    [-128.2, 1],
  ]);
  near(spaced.efl, spacedExpected.efl, 1e-9);
  near(spaced.bfl, spacedExpected.bfl, 1e-9);
  assert.equal(spaced.length, 9.5);
});

test('a cemented interface in one glass is optically absent', () => {
  const options = { aperture: 10, wavelength: D_LINE, sensor: 20 };
  // Rays meet this interface at up to 56 degrees, beyond the 41 degree glass-to-air critical angle.
  const slab = analyze(
    [lens({ r1: 0, r2: -6, diameter: 10, gap: 0 }), lens({ r1: -6, r2: 0, diameter: 10 })],
    options,
  );
  assert.equal(slab.throughput, 1);
  assert.equal(slab.efl, null);
  near(slab.rms, 5 / Math.SQRT2, 1e-5);

  const split = analyze(
    [lens({ r1: 60, r2: -80, thickness: 4, gap: 0 }), lens({ r1: -80, r2: -200, thickness: 3 })],
    options,
  );
  const whole = analyze([lens({ r1: 60, r2: -200, thickness: 7 })], options);
  for (const key of ['efl', 'bfl', 'bestFocus', 'rms']) near(split[key], whole[key], 1e-9);
});

test('analyze rejects unusable beam settings', () => {
  assert.throws(() => analyze([lens()], { aperture: 0, wavelength: 550 }), /Aperture/);
  assert.throws(() => analyze([lens()], { aperture: 5, wavelength: NaN }), /Wavelength/);
  assert.throws(() => analyze([lens()], { aperture: 5, wavelength: 550, sensor: 0 }), /Sensor/);
});
