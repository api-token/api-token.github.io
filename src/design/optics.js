// Meridional optics for a rotationally symmetric lens prescription.
// The optical axis is +x in mm with x = 0 at the first vertex. Light travels left to right.
// A radius is signed: positive when the centre of curvature lies to the right of its vertex,
// 0 for a plane. Elements are ordered left to right as {r1, r2, thickness, diameter, gap, glass},
// where gap is the air space to the next vertex and the last element's gap is ignored.

const EPS = 1e-9;
const SAMPLES = 1024;
const RENDER_RAYS = 11;
const FALLBACK_THROW = 50;

// Sellmeier coefficients, C in µm². Schott catalogue for the N- glasses, Malitson for fused silica.
export const glasses = {
  'N-BK7': {
    B: [1.03961212, 0.231792344, 1.01046945],
    C: [0.00600069867, 0.0200179144, 103.560653],
  },
  'N-F2': {
    B: [1.39757037, 0.159201403, 1.2686543],
    C: [0.00995906143, 0.0546931752, 119.248346],
  },
  'N-SF11': {
    B: [1.73759695, 0.313747346, 1.89878101],
    C: [0.013188707, 0.0623068142, 155.23629],
  },
  'Fused silica': {
    B: [0.6961663, 0.4079426, 0.8974794],
    C: [0.0684043 ** 2, 0.1162414 ** 2, 9.896161 ** 2],
  },
};

export function indexAt(glass, wavelengthNm) {
  if (!Object.hasOwn(glasses, glass)) throw new RangeError(`Unknown glass "${glass}".`);
  const { B, C } = glasses[glass];
  const squared = (wavelengthNm / 1000) ** 2;
  return Math.sqrt(1 + B.reduce((sum, b, i) => sum + (b * squared) / (squared - C[i]), 0));
}

// Axial offset of the surface from its vertex plane at the given height. NaN beyond the hemisphere.
export function sag(radius, height) {
  if (radius === 0) return 0;
  const ratio = height / radius;
  return (height * ratio) / (1 + Math.sqrt(1 - ratio * ratio));
}

const mm = (value) => `${+value.toFixed(3)} mm`;

export function validate(elements) {
  if (!Array.isArray(elements) || elements.length === 0) return 'Add at least one lens element.';
  const final = elements.length - 1;
  for (const [i, element] of elements.entries()) {
    const name = `Element ${i + 1}`;
    if (!element || typeof element !== 'object') return `${name} is not a lens element.`;
    const numbers = ['r1', 'r2', 'thickness', 'diameter', ...(i < final ? ['gap'] : [])];
    for (const key of numbers) {
      if (!Number.isFinite(element[key])) return `${name}: ${key} must be a finite number.`;
    }
    const { r1, r2, thickness, diameter, gap, glass } = element;
    if (!Object.hasOwn(glasses, glass)) {
      return `${name}: unknown glass "${glass}". Choose ${Object.keys(glasses).join(', ')}.`;
    }
    if (diameter <= 0) return `${name}: diameter must be greater than zero.`;
    if (thickness <= 0) return `${name}: centre thickness must be greater than zero.`;
    const semi = diameter / 2;
    for (const [side, radius] of [
      ['front', r1],
      ['back', r2],
    ]) {
      if (radius !== 0 && Math.abs(radius) < semi) {
        return `${name}: ${side} radius ${mm(radius)} cannot span a ${mm(diameter)} diameter. Use |radius| of at least ${mm(semi)} or 0 for a plane.`;
      }
    }
    const edge = thickness + sag(r2, semi) - sag(r1, semi);
    if (edge < -EPS) {
      return `${name}: front and back surfaces cross inside the ${mm(diameter)} diameter (edge thickness ${mm(edge)}). Increase the thickness, flatten a surface or reduce the diameter.`;
    }
    if (i < final && gap < 0) return `${name}: gap must be zero or greater.`;
  }
  for (let i = 0; i < final; i++) {
    const element = elements[i];
    const next = elements[i + 1];
    // The air space between two spheres is monotonic in height, so the vertex and the rim bound it.
    const rim = Math.min(element.diameter, next.diameter) / 2;
    const clearance = element.gap + sag(next.r1, rim) - sag(element.r2, rim);
    if (clearance < -EPS) {
      return `Elements ${i + 1} and ${i + 2} overlap by ${mm(-clearance)} at the rim. Increase the gap or match the facing radii.`;
    }
  }
  return null;
}

// Two surfaces per element. A zero gap between equal radii is a cemented interface: the back
// surface refracts glass to glass and the coincident front surface only applies its aperture.
function surfacesOf(elements, wavelength) {
  const surfaces = [];
  let x = 0;
  let cemented = false;
  elements.forEach((element, i) => {
    const { r1, r2, thickness, diameter, gap, glass } = element;
    const index = indexAt(glass, wavelength);
    const semi = diameter / 2;
    const surface = (radius, at, n1, n2) => ({
      x: at,
      curvature: radius === 0 ? 0 : 1 / radius,
      semi,
      rim: at + sag(radius, semi),
      n1,
      n2,
    });
    surfaces.push(surface(r1, x, cemented ? index : 1, index));
    x += thickness;
    const next = elements[i + 1];
    cemented = Boolean(next) && gap === 0 && r2 === next.r1;
    surfaces.push(surface(r2, x, index, cemented ? indexAt(next.glass, wavelength) : 1));
    if (next) x += gap;
  });
  return surfaces;
}

function paraxial(surfaces) {
  let height = 1;
  let reducedAngle = 0;
  surfaces.forEach((surface, i) => {
    if (i > 0) height += ((surface.x - surfaces[i - 1].x) * reducedAngle) / surface.n1;
    reducedAngle -= height * (surface.n2 - surface.n1) * surface.curvature;
  });
  return { efl: -1 / reducedAngle, bfl: -height / reducedAngle };
}

// Exact Snell trace of one ray entering parallel to the axis at the given height.
function trace(surfaces, height, startX) {
  let x = startX;
  let y = height;
  let dx = 1;
  let dy = 0;
  const points = [[x, y]];
  for (const { x: vertex, curvature, semi, rim, n1, n2 } of surfaces) {
    const px = x - vertex;
    const b = dx - curvature * (px * dx + y * dy);
    const c = curvature * (px * px + y * y) - 2 * px;
    const root = Math.sqrt(b * b - curvature * c);
    const distance = b + root > 0 ? c / (b + root) : NaN;
    const hitX = x + distance * dx;
    const hitY = y + distance * dy;
    if (!(distance >= -EPS) || Math.abs(hitY) > semi) {
      const toRim = Math.max(0, (rim - x) / dx);
      points.push([x + toRim * dx, y + toRim * dy]);
      return { points, blocked: true };
    }
    points.push([hitX, hitY]);
    const normalX = 1 - curvature * (hitX - vertex);
    const normalY = -curvature * hitY;
    const cosIncident = dx * normalX + dy * normalY;
    const ratio = n1 / n2;
    const cosSquared = 1 - ratio * ratio * (1 - cosIncident * cosIncident);
    if (cosSquared < 0) return { points, blocked: true };
    const along = Math.sqrt(cosSquared) - ratio * cosIncident;
    dx = ratio * dx + along * normalX;
    dy = ratio * dy + along * normalY;
    if (dx <= EPS) return { points, blocked: true };
    x = hitX;
    y = hitY;
  }
  return { points, blocked: false, x, y, slope: dy / dx };
}

const finite = (value) => (Number.isFinite(value) ? value : null);

export function analyze(elements, { aperture, wavelength, sensor = null }) {
  const problem = validate(elements);
  if (problem) throw new RangeError(problem);
  if (!(Number.isFinite(aperture) && aperture > 0)) {
    throw new RangeError('Aperture must be a positive beam diameter in mm.');
  }
  if (!(Number.isFinite(wavelength) && wavelength > 0)) {
    throw new RangeError('Wavelength must be a positive number of nanometres.');
  }
  if (sensor !== null && !(Number.isFinite(sensor) && sensor > 0)) {
    throw new RangeError('Sensor must be a positive distance in mm from the last vertex, or null.');
  }

  const surfaces = surfacesOf(elements, wavelength);
  const length = surfaces.at(-1).x;
  const edge = aperture / 2;
  const startX = Math.min(0, surfaces[0].rim) - Math.max(10, length / 4);
  const { efl, bfl } = paraxial(surfaces);

  // Equal-area annuli, so every surviving sample carries the same pupil area.
  // Each is reduced to its height and slope at the last vertex plane.
  const survivors = [];
  for (let i = 0; i < SAMPLES; i++) {
    const ray = trace(surfaces, edge * Math.sqrt((i + 0.5) / SAMPLES), startX);
    if (!ray.blocked) survivors.push([ray.y - (ray.x - length) * ray.slope, ray.slope]);
  }
  let cross = 0;
  let spread = 0;
  for (const [height, slope] of survivors) {
    cross += height * slope;
    spread += slope * slope;
  }
  const focus = -cross / spread;
  const lastRim = Math.max(0, surfaces.at(-1).rim - length);
  const bestFocus = Number.isFinite(focus) && focus > lastRim ? focus : null;
  const plane = sensor ?? bestFocus ?? Math.max(length, FALLBACK_THROW, lastRim);
  const spotRadii = survivors.map(([height, slope]) => height + slope * plane);
  const squares = spotRadii.reduce((sum, r) => sum + r * r, 0);

  const rays = [];
  for (let i = 0; i < RENDER_RAYS; i++) {
    const { points, blocked, x, y, slope } = trace(surfaces, (edge * i) / (RENDER_RAYS - 1), startX);
    if (!blocked) points.push([length + plane, y + (length + plane - x) * slope]);
    rays.push({ points, blocked });
  }

  return {
    efl: finite(efl),
    bfl: finite(bfl),
    bestFocus,
    rms: survivors.length ? finite(Math.sqrt(squares / survivors.length)) : null,
    plane,
    spotRadii,
    throughput: survivors.length / SAMPLES,
    rays,
    length,
  };
}
