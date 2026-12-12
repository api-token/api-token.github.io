import { checkMount, exercise } from './stages.js';
import { glasses, imageClearance, validate } from './optics.js';

const element = (r1, r2, thickness, diameter, gap, glass = 'N-BK7') => ({
  r1,
  r2,
  thickness,
  diameter,
  gap,
  glass,
});

export const shapes = {
  Biconvex: element(45, -45, 7, 28, 12),
  Biconcave: element(-55, 55, 4, 28, 12, 'N-F2'),
  'Plano-convex': element(45, 0, 6, 28, 12),
  'Plano-concave': element(0, 45, 4, 28, 12),
  Meniscus: element(32, 62, 6, 28, 12),
  Window: element(0, 0, 4, 28, 12, 'Fused silica'),
};

export function shape({ r1, r2 }) {
  if (!r1 && !r2) return 'Window';
  if (!r1 || !r2) return r1 > 0 || r2 < 0 ? 'Plano-convex' : 'Plano-concave';
  if (r1 * r2 > 0) return 'Meniscus';
  return r1 > 0 ? 'Biconvex' : 'Biconcave';
}

export const designs = {
  'Air-spaced triplet': [
    { ...element(38, -70, 8, 34, 19), stages: ['shiftZ', 'shiftY'] },
    element(-42, 49, 4, 27, 18, 'N-F2'),
    element(65, -36, 8, 32, 12),
  ],
  'Cemented doublet': [element(45, -36, 8, 30, 0), element(-36, -148, 4, 30, 12, 'N-F2')],
  'Positive singlet': [shapes['Biconvex']],
  'Negative–positive pair': [element(-30, 0, 4, 24, 22), element(48, -48, 8, 36, 12)],
};

export function example(name) {
  if (name === exercise) {
    const d = example('Air-spaced triplet');
    const seat = { shiftY: 1.45, shiftZ: -1.15, tip: -1.6, tilt: 1.25 };
    Object.assign(d.elements[0], seat, { seat });
    return { ...d, name, practice: true, sensor: 27 };
  }
  return {
    name,
    elements: structuredClone(designs[name]),
    aperture: name === 'Negative–positive pair' ? 12 : 22,
    wavelength: 632.8,
    sensor: null,
  };
}

export function check(data) {
  const within = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
  if (!data || !Array.isArray(data.elements) || !within(data.elements.length, 1, 12))
    return 'Use between 1 and 12 elements.';
  if (!within(data.wavelength, 400, 700)) return 'Wavelength must be between 400 and 700 nm.';
  if (!within(data.aperture, 0.1, 120)) return 'Beam diameter must be between 0.1 and 120 mm.';
  if (data.sensor !== null && !within(data.sensor, 0.1, 5000))
    return 'Image distance must be between 0.1 and 5,000 mm.';
  for (const target of ['emitter', 'screen']) {
    if (data[target] !== undefined) {
      const error = checkMount(data[target], target);
      if (error) return error;
    }
  }
  if (data.practice !== undefined && typeof data.practice !== 'boolean') return 'Invalid exercise.';
  if (data.practice && data.sensor === null) return 'Set the screen distance manually.';
  for (const e of data.elements) {
    if (!e || typeof e.glass !== 'string' || !Object.hasOwn(glasses, e.glass))
      return 'Select a catalog glass.';
    const error = checkMount(e);
    if (error) return error;
    if (!within(e.thickness, 0.1, 100) || !within(e.diameter, 1, 120))
      return 'Use thickness 0.1–100 mm and diameter 1–120 mm.';
    if (!within(e.gap, 0, 500)) return 'Air gaps must be between 0 and 500 mm.';
    if (![e.r1, e.r2].every((r) => within(r, -10000, 10000)))
      return 'Enter signed radii in mm, or 0 for a plane.';
  }
  const problem = validate(data.elements);
  if (problem) return problem;
  if (data.sensor !== null && data.sensor + 1e-9 < imageClearance(data.elements))
    return 'Move the image plane past the rear surface of the last lens.';
  return null;
}

export function positions(elements) {
  let x = 0;
  return elements.map((e) => {
    const front = x;
    x += e.thickness + e.gap;
    return front;
  });
}
