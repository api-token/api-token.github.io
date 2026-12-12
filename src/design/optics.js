// Geometric optics for assemblies of spherical and planar elements.
// The optical axis is +x in mm with x = 0 at the first vertex. Light travels left to right.
// A radius is signed: positive when the centre of curvature lies to the right of its vertex,
// 0 for a plane. Elements are ordered left to right as {r1, r2, thickness, diameter, gap, glass},
// where gap is the air space to the next vertex and the last element's gap is ignored.
//
// An element may also carry tip and tilt in degrees and shiftY and shiftZ in mm, all optional.
// They pose it as a rigid body while the beam stays on +x: local vectors turn by
// Rz(tip) * Ry(-tilt) about a pivot on the axis at mid thickness, so positive tip points the lens
// axis toward +y and positive tilt toward +z, and the pivot then moves by [0, shiftY, shiftZ].
// Cemented elements share one pose about the middle of their group.
//
// A design may also carry emitter and screen, both optional. emitter takes the same four fields
// and poses the laser the same way about the centre of its emitting face at [sourceX, 0, 0]: rays
// leave the posed face along its own +x. screen takes shiftY and shiftZ, which move the crosshair
// in a screen that stays square to x. Spots and their centroid are reported from the crosshair.

const EPS = 1e-9;
const SAMPLES = 1024;
const RENDER_RAYS = 11;
const FALLBACK_THROW = 50;
const POSE = { tip: 'degrees', tilt: 'degrees', shiftY: 'mm', shiftZ: 'mm' };
const POSE_LIMIT = 5;
const RINGS = 4;
const SPOKES = 16;
const CLEARANCE_SPOKES = 24;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TURN = 2 * Math.PI;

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

const cementedTo = (element, next) => Boolean(next) && element.gap === 0 && element.r2 === next.r1;

// Rigid pose about a pivot on the axis. m is the row-major rotation, or null when nothing is adjusted.
function poseOf({ tip = 0, tilt = 0, shiftY = 0, shiftZ = 0 }, pivot) {
  const [ca, sa] = [Math.cos((tip * Math.PI) / 180), Math.sin((tip * Math.PI) / 180)];
  const [cb, sb] = [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)];
  return {
    pivot,
    shiftY,
    shiftZ,
    m:
      tip || tilt || shiftY || shiftZ
        ? [ca * cb, -sa, -ca * sb, sa * cb, ca, -sa * sb, sb, 0, cb]
        : null,
  };
}

// Rigid pose of every element.
function framesOf(elements) {
  const frames = [];
  let x = 0;
  let front = 0;
  elements.forEach((element, i) => {
    x += element.thickness;
    const next = elements[i + 1];
    if (!cementedTo(element, next)) {
      const frame = poseOf(element, (front + x) / 2);
      while (frames.length <= i) frames.push(frame);
      if (next) front = x + element.gap;
    }
    if (next) x += element.gap;
  });
  return frames;
}

// Axial position of the laser's emitting face before it is adjusted.
export function sourceX(elements) {
  return Math.min(-28, sag(elements[0].r1, elements[0].diameter / 2) - 25);
}

// Axial position each element turns about: mid thickness, or the middle of its cemented group.
export function pivots(elements) {
  return framesOf(elements).map((frame) => frame.pivot);
}

const rotate = (m, [x, y, z]) => [
  m[0] * x + m[1] * y + m[2] * z,
  m[3] * x + m[4] * y + m[5] * z,
  m[6] * x + m[7] * y + m[8] * z,
];

const unrotate = (m, [x, y, z]) => [
  m[0] * x + m[3] * y + m[6] * z,
  m[1] * x + m[4] * y + m[7] * z,
  m[2] * x + m[5] * y + m[8] * z,
];

function toWorld({ pivot, shiftY, shiftZ, m }, point) {
  if (!m) return point;
  const [x, y, z] = rotate(m, [point[0] - pivot, point[1], point[2]]);
  return [x + pivot, y + shiftY, z + shiftZ];
}

function toLocal({ pivot, shiftY, shiftZ, m }, point) {
  if (!m) return point;
  const [x, y, z] = unrotate(m, [point[0] - pivot, point[1] - shiftY, point[2] - shiftZ]);
  return [x + pivot, y, z];
}

// Whether a posed surface dips through the surface facing it on the neighbouring lens. sign is +1
// for a back surface meeting the next front, -1 for the reverse. Sampled on the vertex and on
// rings out to the rim, where two spheres come closest.
function dips({ radius, vertex, semi, frame }, other, sign) {
  for (let ring = 0; ring <= RINGS; ring++) {
    const height = (semi * ring) / RINGS;
    for (let spoke = 0; spoke < (ring ? CLEARANCE_SPOKES : 1); spoke++) {
      const angle = (TURN * spoke) / CLEARANCE_SPOKES;
      const point = [vertex + sag(radius, height), height * Math.cos(angle), height * Math.sin(angle)];
      const [x, y, z] = toLocal(other.frame, toWorld(frame, point));
      const reach = Math.hypot(y, z);
      if (reach <= other.semi && sign * (x - other.vertex - sag(other.radius, reach)) > EPS) {
        return true;
      }
    }
  }
  return false;
}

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
    for (const [key, unit] of Object.entries(POSE)) {
      const value = element[key];
      if (value !== undefined && !(Number.isFinite(value) && Math.abs(value) <= POSE_LIMIT)) {
        return `${name}: ${key} must be a number from -${POSE_LIMIT} to ${POSE_LIMIT} ${unit}.`;
      }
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
    if (
      cementedTo(element, next) &&
      Object.keys(POSE).some((key) => (element[key] ?? 0) !== (next[key] ?? 0))
    ) {
      return `Elements ${i + 1} and ${i + 2} are cemented and must share the same ${Object.keys(POSE).join(', ')}.`;
    }
  }
  const frames = framesOf(elements);
  if (!frames.some((frame) => frame.m)) return null;
  let front = 0;
  for (let i = 0; i < final; i++) {
    const element = elements[i];
    const next = elements[i + 1];
    const back = front + element.thickness;
    front = back + element.gap;
    if (cementedTo(element, next)) continue;
    const rear = { radius: element.r2, vertex: back, semi: element.diameter / 2, frame: frames[i] };
    const face = { radius: next.r1, vertex: front, semi: next.diameter / 2, frame: frames[i + 1] };
    if (dips(rear, face, 1) || dips(face, rear, -1)) {
      return `Elements ${i + 1} and ${i + 2} collide once misaligned. Increase the gap or reduce the tip, tilt and shift.`;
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
      radius,
      curvature: radius === 0 ? 0 : 1 / radius,
      semi,
      rim: at + sag(radius, semi),
      n1,
      n2,
    });
    surfaces.push(surface(r1, x, cemented ? index : 1, index));
    x += thickness;
    const next = elements[i + 1];
    cemented = cementedTo(element, next);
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

// Distance along a ray to the vertex side of a surface, from the quadratic
// curvature t^2 - 2 b t + c = 0, taking whichever form of the root does not cancel.
// b is negative once the ray starts beyond the centre of curvature, as inside a ball lens.
function toSurface(b, c, curvature) {
  const root = Math.sqrt(b * b - curvature * c);
  if (b < 0) return curvature === 0 ? NaN : (b - root) / curvature;
  return b + root > 0 ? c / (b + root) : NaN;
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
    const distance = toSurface(b, c, curvature);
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

// Exact Snell trace in three dimensions of one ray from a world origin along a unit direction.
// Each surface is met in the frame of its own lens, where it is the same sphere or plane the
// meridional trace uses.
function trace3(surfaces, origin, direction) {
  const points = [origin];
  for (const { x: vertex, curvature, semi, rim, n1, n2, frame } of surfaces) {
    const [x, py, pz] = toLocal(frame, origin);
    const [dx, dy, dz] = frame.m ? unrotate(frame.m, direction) : direction;
    const px = x - vertex;
    const b = dx - curvature * (px * dx + py * dy + pz * dz);
    const c = curvature * (px * px + py * py + pz * pz) - 2 * px;
    const distance = toSurface(b, c, curvature);
    const hit = [x + distance * dx, py + distance * dy, pz + distance * dz];
    const normal = [1 - curvature * (hit[0] - vertex), -curvature * hit[1], -curvature * hit[2]];
    // A negative normal[0] is the far half of the sphere, which is not part of the lens.
    if (!(distance >= -EPS) || Math.hypot(hit[1], hit[2]) > semi || normal[0] < 0) {
      const toRim = dx > 0 ? Math.max(0, (rim - x) / dx) : 0;
      points.push(toWorld(frame, [x + toRim * dx, py + toRim * dy, pz + toRim * dz]));
      return { points, blocked: true };
    }
    origin = toWorld(frame, hit);
    points.push(origin);
    const cosIncident = dx * normal[0] + dy * normal[1] + dz * normal[2];
    const ratio = n1 / n2;
    const cosSquared = 1 - ratio * ratio * (1 - cosIncident * cosIncident);
    if (cosSquared < 0) return { points, blocked: true };
    const along = Math.sqrt(cosSquared) - ratio * cosIncident;
    const refracted = [
      ratio * dx + along * normal[0],
      ratio * dy + along * normal[1],
      ratio * dz + along * normal[2],
    ];
    direction = frame.m ? rotate(frame.m, refracted) : refracted;
    if (direction[0] <= EPS) return { points, blocked: true };
  }
  return { points, blocked: false, origin, direction };
}

// A tilted spherical cap can extend furthest at a tangent point inside its rim.
function reach({ x, radius, semi, frame }, sign) {
  const c = frame.m?.[0] ?? 1;
  const s = Math.sqrt(Math.max(0, 1 - c * c));
  const h = sign * radius < 0 ? Math.min(semi, Math.abs(radius) * s) : semi;
  return x + (x - frame.pivot) * (c - 1) + sag(radius, h) * c + sign * h * s;
}

export function imageClearance(elements) {
  const last = elements.at(-1);
  const x = elements.reduce(
    (total, e, i) => total + e.thickness + (i < elements.length - 1 ? e.gap : 0),
    0,
  );
  const surface = { x, radius: last.r2, semi: last.diameter / 2, frame: framesOf(elements).at(-1) };
  return reach(surface, 1) - x;
}

// Spot statistics and drawable rays for a design with a posed element, emitter or screen.
// Pupil samples are laid out on the emitting face, which only leaves its usual place once posed.
function misaligned(surfaces, edge, sensor, emitter, crosshair) {
  const length = surfaces.at(-1).x;
  const startX = emitter.m
    ? emitter.pivot
    : Math.min(0, reach(surfaces[0], -1)) - Math.max(10, length / 4);
  const beam = emitter.m ? rotate(emitter.m, [1, 0, 0]) : [1, 0, 0];
  const launch = (y, z) => trace3(surfaces, toWorld(emitter, [startX, y, z]), beam);

  // A sunflower spiral of equal-area samples, each paired with its mirror image through the axis
  // so the pupil itself has no centroid. Survivors are reduced to [y, z, dy/dx, dz/dx] at x = length.
  const survivors = [];
  for (let i = 0; i < SAMPLES / 2; i++) {
    const radius = edge * Math.sqrt((i + 0.5) / (SAMPLES / 2));
    const y = radius * Math.cos(i * GOLDEN_ANGLE);
    const z = radius * Math.sin(i * GOLDEN_ANGLE);
    for (const side of [1, -1]) {
      const ray = launch(side * y, side * z);
      if (ray.blocked) continue;
      const [x, hy, hz] = ray.origin;
      const slopeY = ray.direction[1] / ray.direction[0];
      const slopeZ = ray.direction[2] / ray.direction[0];
      survivors.push([hy - (x - length) * slopeY, hz - (x - length) * slopeZ, slopeY, slopeZ]);
    }
  }
  const count = survivors.length;
  const mean = [0, 0, 0, 0];
  for (const survivor of survivors) survivor.forEach((value, k) => (mean[k] += value / count));
  let cross = 0;
  let spread = 0;
  for (const [y, z, slopeY, slopeZ] of survivors) {
    cross += (y - mean[0]) * (slopeY - mean[2]) + (z - mean[1]) * (slopeZ - mean[3]);
    spread += (slopeY - mean[2]) ** 2 + (slopeZ - mean[3]) ** 2;
  }
  // Rotating a collimated beam in and out of a lens frame leaves slopes near 1e-16, not zero.
  const focus = spread > count * 1e-24 ? -cross / spread : NaN;
  const lastRim = Math.max(0, reach(surfaces.at(-1), 1) - length);
  const bestFocus = Number.isFinite(focus) && focus > lastRim ? focus : null;
  const plane = sensor ?? bestFocus ?? Math.max(length, FALLBACK_THROW, lastRim);
  const landed = survivors.map(([y, z, slopeY, slopeZ]) => [y + slopeY * plane, z + slopeZ * plane]);
  const middle = count ? [mean[0] + mean[2] * plane, mean[1] + mean[3] * plane] : null;
  const spotRadii = landed.map(([y, z]) => Math.hypot(y - middle[0], z - middle[1]));
  const squares = spotRadii.reduce((sum, r) => sum + r * r, 0);
  const fromCrosshair = ([y, z]) => [y - crosshair[0], z - crosshair[1]];
  const spots = landed.map(fromCrosshair);
  const centroid = middle && fromCrosshair(middle);

  // The centre, then rings from the inside out. Each ring starts one step past +y and turns toward
  // +z, so the bottom meridian is its eighth ray and the top meridian closes it.
  const starts = [[0, 0]];
  for (let ring = 1; ring <= RINGS; ring++) {
    for (let spoke = 1; spoke <= SPOKES; spoke++) {
      const quarter = ((spoke % SPOKES) * 4) / SPOKES;
      const angle = (quarter * Math.PI) / 2;
      const radius = (edge * ring) / RINGS;
      starts.push([
        Number.isInteger(quarter) ? radius * [1, 0, -1, 0][quarter] : radius * Math.cos(angle),
        Number.isInteger(quarter) ? radius * [0, 1, 0, -1][quarter] : radius * Math.sin(angle),
      ]);
    }
  }
  const rays = starts.map(([y, z]) => {
    const { points, blocked, origin, direction } = launch(y, z);
    if (!blocked) {
      const along = (length + plane - origin[0]) / direction[0];
      points.push([length + plane, origin[1] + along * direction[1], origin[2] + along * direction[2]]);
    }
    return { points, blocked };
  });

  return {
    bestFocus,
    rms: count ? finite(Math.sqrt(squares / count)) : null,
    plane,
    spotRadii,
    spots,
    centroid,
    throughput: count / SAMPLES,
    rays,
    length,
    aligned: false,
  };
}

const finite = (value) => (Number.isFinite(value) ? value : null);

export function analyze(elements, { aperture, wavelength, sensor = null, emitter, screen }) {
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
  const frames = framesOf(elements);
  const laser = poseOf(emitter ?? {}, sourceX(elements));
  const crosshair = [screen?.shiftY || 0, screen?.shiftZ || 0];
  if (frames.some((frame) => frame.m) || laser.m || crosshair[0] || crosshair[1]) {
    const { efl, bfl } = paraxial(surfaces);
    surfaces.forEach((surface, i) => (surface.frame = frames[i >> 1]));
    return {
      efl: finite(efl),
      bfl: finite(bfl),
      ...misaligned(surfaces, edge, sensor, laser, crosshair),
    };
  }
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
    aligned: true,
  };
}
