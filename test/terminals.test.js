import assert from 'node:assert/strict';
import test from 'node:test';

import { analyze, indexAt, sag, sourceX } from '../src/design/optics.js';

const D_LINE = 587.5618;
const DEG = Math.PI / 180;

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} is not within ${tolerance} of ${expected}`,
  );
}

function nearPoint(actual, expected, tolerance = 1e-9) {
  assert.equal(actual.length, expected.length);
  actual.forEach((value, k) => near(value, expected[k], tolerance));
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

const window = lens({ r1: 0, r2: 0, thickness: 4 });

// Plane side first, so only the sphere of radius R refracts a beam parallel to the lens axis.
const R = 50;
const planoConvex = lens({ r1: 0, r2: -R, thickness: 5, diameter: 40 });

// Height past the last vertex of the ray that entered that lens at height h, by trigonometry.
function planoConvexHeight(n, h, z) {
  const incidence = Math.asin(h / R);
  const refraction = Math.asin((n * h) / R);
  return h - (z - sag(-R, h)) * Math.tan(refraction - incidence);
}

// The emitter's own axes in the world for Rz(tip) * Ry(-tilt): along the beam, then across it.
function emitterAxes(tip, tilt) {
  const [ca, sa] = [Math.cos(tip * DEG), Math.sin(tip * DEG)];
  const [cb, sb] = [Math.cos(tilt * DEG), Math.sin(tilt * DEG)];
  return { beam: [ca * cb, sa * cb, sb], up: [-sa, ca, 0], side: [-ca * sb, -sa * sb, cb] };
}

const unit = ([x, y, z]) => [x, y, z].map((value) => value / Math.hypot(x, y, z));
const heading = (ray) => unit(ray.points.at(-1).map((value, k) => value - ray.points.at(-2)[k]));

test('the laser aperture stands clear of the first surface', () => {
  assert.equal(sourceX([window]), -28);
  assert.equal(sourceX([lens()]), -28);
  // A concave front reaches back to its rim, 10 mm ahead of the vertex here.
  const concave = lens({ r1: -25, r2: 0, diameter: 40 });
  near(sourceX([concave]), -35, 1e-12);
  assert.equal(sourceX([concave, window]), sourceX([concave]));
});

test('zero emitter and screen adjustments leave every analysis untouched', () => {
  const options = { aperture: 20, wavelength: D_LINE, sensor: 90 };
  const zeroed = {
    ...options,
    emitter: { tip: 0, tilt: -0, shiftY: 0, shiftZ: 0 },
    screen: { shiftY: -0, shiftZ: 0 },
  };
  const centred = analyze([planoConvex], options);
  assert.equal(centred.aligned, true);
  assert.deepEqual(analyze([planoConvex], zeroed), centred);
  assert.deepEqual(analyze([planoConvex], { ...options, emitter: {}, screen: {} }), centred);

  const posed = [{ ...planoConvex, tip: 1.5, shiftZ: -0.6 }];
  assert.deepEqual(analyze(posed, zeroed), analyze(posed, options));
});

test('moving the crosshair re-references the spots and nothing else', () => {
  const options = { aperture: 12, wavelength: D_LINE, sensor: 70 };
  const posed = [{ ...planoConvex, tip: 2, tilt: -1, shiftY: 0.5 }];
  const base = analyze(posed, options);
  const moved = analyze(posed, { ...options, screen: { shiftY: 0.7, shiftZ: -1.1 } });

  assert.deepEqual(
    moved.spots,
    base.spots.map(([y, z]) => [y - 0.7, z + 1.1]),
  );
  assert.deepEqual(moved.centroid, [base.centroid[0] - 0.7, base.centroid[1] + 1.1]);
  assert.deepEqual({ ...moved, spots: null, centroid: null }, { ...base, spots: null, centroid: null });

  // On an otherwise aligned bench the beam lands on the axis, so the crosshair alone is off.
  const alone = analyze([planoConvex], { ...options, screen: { shiftZ: 2 } });
  assert.equal(alone.aligned, false);
  assert.equal(alone.spots.length, 1024);
  nearPoint(alone.centroid, [0, -2], 1e-12);
  assert.deepEqual(alone.rays[0].points.at(-1), [alone.length + 70, 0, 0]);
  assert.equal(alone.rays[0].points[0][0] < 0, true);
});

test('a decentred emitter matches closed-form refraction about the lens axis', () => {
  const n = indexAt('N-BK7', D_LINE);
  const [a, b] = [3, -2];
  const options = { aperture: 10, wavelength: D_LINE, sensor: 80 };
  const result = analyze([planoConvex], { ...options, emitter: { shiftY: a, shiftZ: b } });
  assert.equal(result.aligned, false);
  assert.equal(result.throughput, 1);
  assert.equal(result.rays.length, 65);

  result.rays.forEach((ray, k) => {
    const [x, y, z] = ray.points[0];
    assert.equal(x, sourceX([planoConvex]));
    near(Math.hypot(y - a, z - b), (5 * Math.ceil(k / 16)) / 4, 1e-12);
    const h = Math.hypot(y, z);
    const scale = planoConvexHeight(n, h, 80) / h;
    nearPoint(ray.points.at(-1), [result.length + 80, y * scale, z * scale]);
  });

  // Sliding the laser one way is sliding the lens the other, seen from the laser.
  const dual = analyze([{ ...planoConvex, shiftY: -a, shiftZ: -b }], options);
  nearPoint(result.centroid, [dual.centroid[0] + a, dual.centroid[1] + b]);
  result.spots.forEach((spot, i) => nearPoint(spot, [dual.spots[i][0] + a, dual.spots[i][1] + b]));
  near(result.rms, dual.rms, 1e-12);
  near(result.bestFocus, dual.bestFocus, 1e-9);
});

test('a posed emitter sends a collimated beam through a window by the plate formula', () => {
  const n = indexAt('N-BK7', D_LINE);
  const emitter = { tip: 3, tilt: -2, shiftY: 1.5, shiftZ: -0.8 };
  const { beam, up, side } = emitterAxes(emitter.tip, emitter.tilt);
  const options = { aperture: 8, wavelength: D_LINE, sensor: 60 };
  const result = analyze([window], { ...options, emitter });
  const source = sourceX([window]);
  const screen = result.length + 60;
  assert.equal(result.bestFocus, null);
  assert.equal(result.throughput, 1);

  // Positive tip aims toward +y and positive tilt toward +z, as for a lens.
  assert.ok(beam[1] > 0 && beam[2] < 0);
  const incidence = Math.acos(beam[0]);
  const inside = Math.asin(Math.sin(incidence) / n);
  const across = [beam[1] / Math.sin(incidence), beam[2] / Math.sin(incidence)];
  // Sideways travel from a start point to the plane at x, with the plate in the way or not.
  const landing = (start, x, glass) => {
    const travel = (x - start[0] - glass) * Math.tan(incidence) + glass * Math.tan(inside);
    return [x, start[1] + across[0] * travel, start[2] + across[1] * travel];
  };

  result.rays.forEach((ray, k) => {
    assert.equal(ray.blocked, false);
    assert.equal(ray.points.length, 4);
    const [start] = ray.points;
    const offset = [start[0] - source, start[1] - emitter.shiftY, start[2] - emitter.shiftZ];
    near(offset[0] * beam[0] + offset[1] * beam[1] + offset[2] * beam[2], 0, 1e-12);
    near(Math.hypot(...offset), Math.ceil(k / 16), 1e-12);
    nearPoint(ray.points[1], landing(start, 0, 0));
    nearPoint(ray.points[2], landing(start, 4, 4));
    nearPoint(ray.points[3], landing(start, screen, 4));
    nearPoint(heading(ray), beam, 1e-12);
  });

  // The fourth ray of the first ring left the face along its own +z, the last along its own +y.
  const [centre] = result.rays[0].points;
  nearPoint(
    result.rays[4].points[0],
    centre.map((value, k) => value + side[k]),
    1e-12,
  );
  nearPoint(
    result.rays[16].points[0],
    centre.map((value, k) => value + up[k]),
    1e-12,
  );
  assert.deepEqual(centre, [source, emitter.shiftY, emitter.shiftZ]);

  // A beam that is clipped nowhere keeps its centroid on the chief ray. Its round section meets
  // the square-on screen as an ellipse stretched by 1 / cos(incidence) along the lean.
  const chief = landing(centre, screen, 4).slice(1);
  nearPoint(result.centroid, chief);
  assert.ok(result.rms > 4 / Math.SQRT2 && result.rms < 4 / Math.SQRT2 / beam[0]);

  // Putting the crosshair on that spot is what centring the screen means.
  const crosshair = { shiftY: chief[0], shiftZ: chief[1] };
  const centred = analyze([window], { ...options, emitter, screen: crosshair });
  nearPoint(centred.centroid, [0, 0]);
  assert.equal(centred.rms, result.rms);
  assert.deepEqual(centred.rays, result.rays);

  // A pure translation leaves the section round: equal-area samples have rms radius edge / sqrt 2.
  const slid = analyze([window], { ...options, emitter: { shiftY: 2 }, screen: { shiftY: 2 } });
  near(slid.rms, 4 / Math.SQRT2, 1e-12);
  nearPoint(slid.centroid, [0, 0], 1e-12);
});

test('turning the emitter is turning the lens the other way about its pivot', () => {
  const element = lens();
  const pivot = 2.5;
  const source = sourceX([element]);
  const options = { aperture: 10, wavelength: D_LINE, sensor: 95 };
  const angle = 3;
  const [c, s] = [Math.cos(angle * DEG), Math.sin(angle * DEG)];
  // The chief ray still crosses the axis at the lens pivot, so the face is slid to stay on it.
  const slide = (pivot - source) * Math.tan(angle * DEG);
  const cases = [
    {
      pose: { tip: angle },
      emitter: { tip: -angle, shiftY: slide },
      undo: ([x, y, z]) => [c * x + s * y, c * y - s * x, z],
    },
    {
      pose: { tilt: angle },
      emitter: { tilt: -angle, shiftZ: slide },
      undo: ([x, y, z]) => [c * x + s * z, y, c * z - s * x],
    },
  ];
  for (const { pose, emitter, undo } of cases) {
    const turnedLens = analyze([{ ...element, ...pose }], options);
    const turnedBeam = analyze([element], { ...options, emitter });
    assert.equal(turnedBeam.throughput, 1);
    turnedBeam.rays.forEach((ray, k) => {
      const twin = turnedLens.rays[k];
      assert.equal(ray.points.length, 4);
      for (const j of [1, 2]) {
        const [x, y, z] = undo([twin.points[j][0] - pivot, twin.points[j][1], twin.points[j][2]]);
        nearPoint(ray.points[j], [x + pivot, y, z]);
      }
      nearPoint(heading(ray), undo(heading(twin)));
      assert.equal(ray.points[3][0], turnedBeam.length + 95);
    });
  }
});

test('a beam aimed through the centre of a ball lens is the on-axis beam turned', () => {
  const ball = lens({ r1: 5, r2: -5, thickness: 10, diameter: 10 });
  const source = sourceX([ball]);
  const { beam } = emitterAxes(4, -3);
  const emitter = {
    tip: 4,
    tilt: -3,
    shiftY: (-(5 - source) * beam[1]) / beam[0],
    shiftZ: (-(5 - source) * beam[2]) / beam[0],
  };
  const options = { aperture: 2, wavelength: D_LINE, sensor: 20 };
  const result = analyze([ball], { ...options, emitter });
  const straight = analyze([ball], { ...options, screen: { shiftY: 1 } });
  assert.equal(result.throughput, 1);

  // The chief ray meets both surfaces head on and leaves undeviated.
  for (const [x, y, z] of result.rays[0].points) {
    nearPoint([y, z], [((x - 5) * beam[1]) / beam[0], ((x - 5) * beam[2]) / beam[0]]);
  }
  assert.equal(result.rays[0].points.at(-1)[0], 30);

  // Every other ray bends toward the chief ray exactly as its on-axis twin bends toward the axis.
  result.rays.forEach((ray, k) => {
    const [x, y, z] = heading(ray);
    near(x * beam[0] + y * beam[1] + z * beam[2], heading(straight.rays[k])[0], 1e-12);
  });
});

test('a beam that misses the lens reports nothing rather than failing', () => {
  const small = lens({ diameter: 6 });
  const result = analyze([small], {
    aperture: 2,
    wavelength: D_LINE,
    emitter: { shiftY: 5 },
    screen: { shiftY: 1, shiftZ: 1 },
  });
  assert.equal(result.throughput, 0);
  assert.equal(result.centroid, null);
  assert.equal(result.rms, null);
  assert.deepEqual(result.spots, []);
  assert.ok(result.rays.every((ray) => ray.blocked && ray.points[0][0] === sourceX([small])));
});
