import assert from 'node:assert/strict';
import test from 'node:test';

import { analyze, indexAt, pivots, sag, validate } from '../src/design/optics.js';

const D_LINE = 587.5618;
const DEG = Math.PI / 180;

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

const window = (extra) => lens({ r1: 0, r2: 0, thickness: 4, ...extra });

// Plane side first, so only the sphere of radius R refracts a beam parallel to the lens axis.
const R = 50;
const planoConvex = lens({ r1: 0, r2: -R, thickness: 5, diameter: 40 });

// Height past the last vertex of the ray that entered that lens at height h, by trigonometry.
function planoConvexHeight(n, h, z) {
  const incidence = Math.asin(h / R);
  const refraction = Math.asin((n * h) / R);
  return h - (z - sag(-R, h)) * Math.tan(refraction - incidence);
}

// Sideways walk of a ray through a plate of the given thickness tilted by angle to the beam.
function plateWalk(n, thickness, angle) {
  return thickness * Math.sin(angle) * (1 - Math.cos(angle) / Math.sqrt(n * n - Math.sin(angle) ** 2));
}

test('zero pose values leave the centred analysis untouched', () => {
  const options = { aperture: 20, wavelength: D_LINE };
  const plain = analyze([planoConvex], options);
  const zeroed = analyze([{ ...planoConvex, tip: 0, tilt: 0, shiftY: 0, shiftZ: -0 }], options);
  assert.deepEqual(zeroed, plain);
  assert.equal(plain.aligned, true);
  assert.equal(plain.rays.length, 11);
  assert.equal(plain.rays[0].points[0].length, 2);
  assert.equal('spots' in plain, false);
});

test('validate bounds every pose field', () => {
  assert.equal(validate([lens({ tip: 5, tilt: -5, shiftY: 5, shiftZ: -5 })]), null);
  assert.match(validate([lens({ tip: 5.01 })]), /Element 1: tip must be a number from -5 to 5 degrees/);
  assert.match(validate([lens({ tilt: -6 })]), /Element 1: tilt must be a number from -5 to 5 degrees/);
  assert.match(validate([lens({ shiftY: 7 })]), /Element 1: shiftY must be a number from -5 to 5 mm/);
  assert.match(validate([lens({ gap: 9 }), lens({ shiftZ: NaN })]), /Element 2: shiftZ must be/);
  assert.match(validate([lens({ tip: '1' })]), /tip must be a number/);
  assert.match(validate([lens({ tilt: null })]), /tilt must be a number/);
  assert.throws(() => analyze([lens({ tip: 9 })], { aperture: 5, wavelength: 550 }), {
    name: 'RangeError',
    message: /tip must be a number/,
  });
});

test('a cemented group moves as one body about its own middle', () => {
  const front = lens({ r1: 60, r2: -80, thickness: 4, gap: 0 });
  const back = lens({ r1: -80, r2: -200, thickness: 3 });
  const pose = { tip: 2, tilt: -3, shiftY: 0.4, shiftZ: -0.7 };
  assert.match(
    validate([{ ...front, tip: 1 }, back]),
    /Elements 1 and 2 are cemented and must share the same tip, tilt, shiftY, shiftZ/,
  );
  assert.match(validate([front, { ...back, shiftZ: 0.1 }]), /Elements 1 and 2 are cemented/);
  assert.equal(
    validate([
      { ...front, ...pose },
      { ...back, ...pose },
    ]),
    null,
  );
  assert.deepEqual(pivots([front, back]), [3.5, 3.5]);
  assert.deepEqual(
    pivots([lens({ gap: 3 }), front, { ...back, gap: 2 }, lens()]),
    [2.5, 11.5, 11.5, 19.5],
  );

  // One glass throughout, so the split pair must act exactly like the single lens it adds up to.
  const options = { aperture: 10, wavelength: D_LINE, sensor: 20 };
  const split = analyze(
    [
      { ...front, ...pose },
      { ...back, ...pose },
    ],
    options,
  );
  const whole = analyze([lens({ r1: 60, r2: -200, thickness: 7, ...pose })], options);
  assert.equal(split.aligned, false);
  for (const key of ['efl', 'bfl', 'bestFocus', 'rms', 'throughput']) near(split[key], whole[key], 1e-9);
  for (const axis of [0, 1]) near(split.centroid[axis], whole.centroid[axis], 1e-9);
  split.rays.forEach((ray, k) => {
    assert.equal(ray.points.length, 6);
    for (const axis of [0, 1, 2]) {
      near(ray.points[3][axis], ray.points[2][axis], 1e-12);
      near(ray.points.at(-1)[axis], whole.rays[k].points.at(-1)[axis], 1e-9);
    }
  });
});

test('a tilted window walks the beam sideways without bending it', () => {
  const n = indexAt('N-BK7', D_LINE);
  const options = { aperture: 12, wavelength: D_LINE, sensor: 30 };
  const cases = [
    [{ tip: 5 }, [1, 0]],
    [{ tip: -3 }, [-1, 0]],
    [{ tilt: 4 }, [0, 1]],
    [{ tilt: -2.5 }, [0, -1]],
  ];
  // Tip then tilt leaves the plate normal at [cos tip cos tilt, sin tip cos tilt, sin tilt].
  const [tip, tilt] = [4 * DEG, -3 * DEG];
  const lean = Math.hypot(Math.sin(tip) * Math.cos(tilt), Math.sin(tilt));
  cases.push([{ tip: 4, tilt: -3 }, [(Math.sin(tip) * Math.cos(tilt)) / lean, Math.sin(tilt) / lean]]);
  for (const [pose, toward] of cases) {
    const result = analyze([window(pose)], options);
    const angle = Math.acos(Math.cos((pose.tip ?? 0) * DEG) * Math.cos((pose.tilt ?? 0) * DEG));
    const walk = plateWalk(n, 4, angle);
    assert.equal(result.aligned, false);
    assert.equal(result.efl, null);
    assert.equal(result.bestFocus, null);
    assert.equal(result.plane, 30);
    assert.equal(result.length, 4);
    assert.equal(result.throughput, 1);
    assert.equal(result.spots.length, 1024);
    near(result.centroid[0], walk * toward[0], 1e-12);
    near(result.centroid[1], walk * toward[1], 1e-12);
    near(result.rms, 6 / Math.SQRT2, 1e-12);
    for (const ray of result.rays) {
      assert.equal(ray.blocked, false);
      assert.equal(ray.points.length, 4);
      const [start, , exit, end] = ray.points;
      assert.equal(end[0], 34);
      for (const point of [exit, end]) {
        near(point[1], start[1] + walk * toward[0], 1e-12);
        near(point[2], start[2] + walk * toward[1], 1e-12);
      }
    }
  }
});

test('a decentred lens matches closed-form refraction about its shifted axis', () => {
  const n = indexAt('N-BK7', D_LINE);
  const [shiftY, shiftZ] = [2, -1.5];
  const shifted = [{ ...planoConvex, shiftY, shiftZ }];
  const paraxialFocus = R / (n - 1);
  const spot = (y, z, plane) => {
    const h = Math.hypot(y - shiftY, z - shiftZ);
    const scale = planoConvexHeight(n, h, plane) / h;
    return [shiftY + (y - shiftY) * scale, shiftZ + (z - shiftZ) * scale];
  };
  // Uniform pupil by midpoint rule on equal-area annuli.
  const integrate = (edge, plane) => {
    const [rings, spokes] = [300, 360];
    const sum = [0, 0, 0];
    for (let i = 0; i < rings; i++) {
      const radius = edge * Math.sqrt((i + 0.5) / rings);
      for (let k = 0; k < spokes; k++) {
        const angle = (2 * Math.PI * (k + 0.5)) / spokes;
        const [y, z] = spot(radius * Math.cos(angle), radius * Math.sin(angle), plane);
        sum[0] += y;
        sum[1] += z;
        sum[2] += y * y + z * z;
      }
    }
    const [y, z, square] = sum.map((value) => value / (rings * spokes));
    return { centroid: [y, z], rms: Math.sqrt(square - y * y - z * z) };
  };

  const fixed = analyze(shifted, { aperture: 20, wavelength: D_LINE, sensor: paraxialFocus });
  near(fixed.efl, paraxialFocus, 1e-9);
  near(fixed.bfl, paraxialFocus, 1e-9);
  assert.equal(fixed.throughput, 1);
  for (const ray of fixed.rays) {
    const [start, , , end] = ray.points;
    const expected = spot(start[1], start[2], paraxialFocus);
    near(end[0], 5 + paraxialFocus, 1e-12);
    near(end[1], expected[0], 1e-9);
    near(end[2], expected[1], 1e-9);
  }
  // The axial ray of the beam is off the lens axis, yet a paraxial focus still lands on that axis.
  near(fixed.rays[0].points.at(-1)[1], shiftY, 0.02);
  const expected = integrate(10, paraxialFocus);
  near(fixed.centroid[0], expected.centroid[0], 2e-4);
  near(fixed.centroid[1], expected.centroid[1], 2e-4);
  near(fixed.rms, expected.rms, 2e-4);
  near(Math.sqrt(fixed.spotRadii.reduce((sum, r) => sum + r * r, 0) / 1024), fixed.rms, 1e-12);
  fixed.spots.forEach(([y, z], i) => {
    near(Math.hypot(y - fixed.centroid[0], z - fixed.centroid[1]), fixed.spotRadii[i], 1e-12);
  });

  const auto = analyze(shifted, { aperture: 20, wavelength: D_LINE, sensor: null });
  assert.equal(auto.plane, auto.bestFocus);
  assert.ok(auto.bestFocus < paraxialFocus, 'spherical aberration pulls best focus inward');
  near(auto.rms, integrate(10, auto.bestFocus).rms, 2e-4);
  for (const offset of [-0.05, 0.05]) {
    const moved = analyze(shifted, {
      aperture: 20,
      wavelength: D_LINE,
      sensor: auto.bestFocus + offset,
    });
    assert.ok(moved.rms > auto.rms, 'best focus minimises the rms about the centroid');
  }
});

test('a ball lens pivots about its centre, so tilting it changes nothing', () => {
  const ball = lens({ r1: 5, r2: -5, thickness: 10, diameter: 10, glass: 'Fused silica' });
  const options = { aperture: 2, wavelength: 632.8 };
  const centred = analyze([ball], options);
  const tilted = analyze([{ ...ball, tip: 3, tilt: -2 }], options);
  assert.deepEqual(pivots([ball]), [5]);
  assert.equal(centred.throughput, 1);
  assert.equal(tilted.throughput, 1);
  near(tilted.efl, centred.efl, 0);
  near(tilted.centroid[0], 0, 1e-12);
  near(tilted.centroid[1], 0, 1e-12);
  // The spot statistics use 512 radii where the meridional trace uses 1024.
  near(tilted.bestFocus, centred.bestFocus, 1e-6);
  near(tilted.rms, centred.rms, 1e-7);
  // Rays 5 and 10 of the meridional fan share their height with the top of rings 2 and 4.
  const fixed = { ...options, sensor: centred.bestFocus };
  const fan = analyze([ball], fixed).rays;
  const rings = analyze([{ ...ball, tip: 3, tilt: -2 }], fixed).rays;
  for (const [meridional, top] of [
    [5, 32],
    [10, 64],
  ]) {
    const expected = fan[meridional].points.at(-1)[1];
    near(rings[top].points.at(-1)[1], expected, 1e-12);
    near(rings[top].points.at(-1)[2], 0, 1e-12);
    for (const ray of rings.slice(top - 15, top + 1)) {
      near(Math.hypot(ray.points.at(-1)[1], ray.points.at(-1)[2]), Math.abs(expected), 1e-12);
    }
  }
});

test('tilting a lens moves the image by the pivot to rear nodal point lever', () => {
  const thick = lens({ r1: 40, r2: 0, thickness: 10 });
  const base = analyze([thick], { aperture: 0.5, wavelength: D_LINE });
  // The rear nodal point sits bfl - efl past the last vertex, and the pivot is at mid thickness.
  const lever = thick.thickness / 2 + base.bfl - base.efl;
  assert.ok(lever < -1, 'this lens has its nodal point well in front of the pivot');
  const at = (pose) =>
    analyze([{ ...thick, ...pose }], { aperture: 0.5, wavelength: D_LINE, sensor: base.bfl });

  for (const [degrees, tolerance] of [
    [0.2, 5e-7],
    [-0.2, 5e-7],
    [1, 5e-5],
  ]) {
    const expected = lever * Math.sin(degrees * DEG);
    const tipped = at({ tip: degrees });
    near(tipped.centroid[0], expected, tolerance);
    near(tipped.centroid[1], 0, 1e-9);
    near(tipped.efl, base.efl, 0);
    near(tipped.bfl, base.bfl, 0);
    const tilted = at({ tilt: degrees });
    near(tilted.centroid[1], expected, tolerance);
    near(tilted.centroid[0], 0, 1e-9);
    // Tip and tilt are the same motion a quarter turn apart.
    near(tilted.rays[0].points.at(-1)[2], tipped.rays[0].points.at(-1)[1], 1e-12);
    near(tilted.rms, tipped.rms, 1e-6);
  }
  // Together they aim the lens axis at [cos tip cos tilt, sin tip cos tilt, sin tilt].
  const both = at({ tip: 0.2, tilt: -0.1 });
  near(both.centroid[0], lever * Math.sin(0.2 * DEG) * Math.cos(0.1 * DEG), 5e-7);
  near(both.centroid[1], lever * Math.sin(-0.1 * DEG), 5e-7);
});

test('clipping follows the posed aperture', () => {
  // A 10 mm beam through a 10 mm window moved half a diameter: the overlap of two equal circles.
  const options = { aperture: 10, wavelength: 550, sensor: 20 };
  const result = analyze([window({ diameter: 10, shiftY: 5 })], options);
  near(result.throughput, 2 / 3 - Math.sqrt(3) / (2 * Math.PI), 0.01);
  assert.equal(result.spots.length, result.throughput * 1024);
  assert.equal(result.spotRadii.length, result.spots.length);
  near(result.centroid[0], 2.5, 0.05);
  near(result.centroid[1], 0, 0.05);
  for (const ray of result.rays) {
    const [start] = ray.points;
    assert.equal(ray.blocked, Math.hypot(start[1] - 5, start[2]) > 5);
    assert.equal(ray.points.length, ray.blocked ? 2 : 4);
    // A blocked ray stops in the plane of the rim it missed.
    if (ray.blocked)
      [0, start[1], start[2]].forEach((value, axis) => near(ray.points[1][axis], value, 1e-12));
  }

  const missed = analyze([window({ diameter: 4, shiftY: 5, shiftZ: 5 })], { ...options, aperture: 2 });
  assert.equal(missed.throughput, 0);
  assert.equal(missed.centroid, null);
  assert.equal(missed.rms, null);
  assert.equal(missed.bestFocus, null);
  assert.deepEqual(missed.spots, []);
  assert.deepEqual(missed.spotRadii, []);
  assert.equal(missed.plane, 20);
  assert.ok(missed.rays.every((ray) => ray.blocked));
});

test('rays are a centre and four rings of sixteen, ready to draw', () => {
  const result = analyze([lens({ tip: 1 })], { aperture: 8, wavelength: 550, sensor: 40 });
  assert.equal(result.rays.length, 65);
  assert.deepEqual(result.rays[0].points[0].slice(1), [0, 0]);
  const startX = result.rays[0].points[0][0];
  assert.ok(startX <= -10, 'starts clear of the front surface');
  result.rays.forEach((ray, k) => {
    assert.equal(ray.blocked, false);
    assert.equal(ray.points.length, 4);
    for (const point of ray.points) {
      assert.equal(point.length, 3);
      assert.ok(point.every(Number.isFinite));
    }
    assert.equal(ray.points[0][0], startX);
    assert.equal(ray.points.at(-1)[0], result.length + result.plane);
    if (k === 0) return;
    const ring = Math.ceil(k / 16);
    const spoke = (k - 1) % 16;
    const angle = (2 * Math.PI * (spoke + 1)) / 16;
    near(ray.points[0][1], ring * Math.cos(angle), 1e-12);
    near(ray.points[0][2], ring * Math.sin(angle), 1e-12);
  });
  for (const ring of [1, 2, 3, 4]) {
    assert.deepEqual(result.rays[16 * ring].points[0].slice(1), [ring, 0], 'top meridian');
    assert.deepEqual(result.rays[16 * ring - 8].points[0].slice(1), [-ring, 0], 'bottom meridian');
    assert.deepEqual(result.rays[16 * ring - 12].points[0].slice(1), [0, ring]);
    assert.deepEqual(result.rays[16 * ring - 4].points[0].slice(1), [0, -ring]);
  }
});

test('a posed element is traced in sequence with aligned neighbours', () => {
  const n = indexAt('N-BK7', D_LINE);
  const options = { aperture: 6, wavelength: D_LINE, sensor: 40 };
  const pair = [lens({ gap: 10 }), window({ tip: 5 })];
  assert.equal(validate(pair), null);
  const result = analyze(pair, options);
  const centred = analyze([pair[0], window()], options);
  near(result.efl, centred.efl, 0);
  assert.equal(result.length, 19);
  // The axial ray leaves the lens undeviated, so the plate walks it by the collimated amount.
  const axial = result.rays[0].points;
  assert.equal(axial.length, 6);
  near(axial.at(-1)[1], plateWalk(n, 4, 5 * DEG), 1e-12);
  near(axial.at(-1)[2], 0, 1e-12);
  // Up to the plate the rings repeat the meridional fan: ring 2 is height 1.5, fan ray 5.
  near(result.rays[32].points[2][1], centred.rays[5].points[2][1], 1e-12);
  near(result.rays[32].points[2][0], centred.rays[5].points[2][0], 1e-12);
});

test('validate refuses poses that push neighbours into each other', () => {
  assert.equal(validate([lens({ gap: 0.05 }), lens()]), null);
  assert.match(
    validate([lens({ gap: 0.05, tip: 5 }), lens()]),
    /Elements 1 and 2 collide once misaligned\. Increase the gap/,
  );
  assert.match(validate([lens({ gap: 0.05 }), lens({ tilt: -5 })]), /Elements 1 and 2 collide/);
  assert.equal(validate([lens({ gap: 3, tip: 5 }), lens({ tilt: -5 })]), null);
  // Convex faces touching at the vertex only clear each other while they stay on the axis.
  const touching = [lens({ r2: -50, gap: 0 }), lens({ r1: 50 })];
  assert.equal(validate(touching), null);
  assert.match(validate([{ ...touching[0], tip: 1 }, touching[1]]), /collide once misaligned/);
  // Concave faces meeting at the rim leave air in the middle but no room to tilt.
  const rims = [lens({ r2: 40, gap: 2 * sag(40, 12.5) }), lens({ r1: -40 })];
  assert.equal(validate(rims), null);
  assert.match(validate([rims[0], { ...rims[1], tip: 1 }]), /Elements 1 and 2 collide/);
  assert.equal(
    validate([
      { ...rims[0], gap: 8 },
      { ...rims[1], tip: 1 },
    ]),
    null,
  );
  assert.throws(() => analyze([lens({ gap: 0.05, tip: 5 }), lens()], { aperture: 5, wavelength: 550 }), {
    name: 'RangeError',
    message: /collide once misaligned/,
  });
});

test('a centred ball lens passes the whole beam', () => {
  const ball = lens({ r1: 5, r2: -5, thickness: 10, diameter: 10, glass: 'Fused silica' });
  const result = analyze([ball], { aperture: 2, wavelength: 632.8 });
  assert.equal(result.throughput, 1);
  assert.ok(result.rays.every((ray) => !ray.blocked && ray.points.length === 4));
  assert.ok(result.bestFocus < result.bfl);
});
