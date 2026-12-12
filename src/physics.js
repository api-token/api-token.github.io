// Planar ray optics. Millimetres, x right, y up, angles in degrees counter-clockwise.
//
// A part is a line segment through (x, y) perpendicular to its normal `angle`.
// A ray carries a Jones vector [Re P, Im P, Re S, Im S] whose squared length is its power in mW.
// P lies in the board plane, to the left of travel seen from above. S is vertical.
// Axis angles run from P toward S, using the part normal as the reference direction.

const BOARD = { x: 540, y: 255 };
const APERTURE = 60;
const MOUNT = 70;
const SAMPLES = 1025;
const SHOWN = 9;
const SEGMENT_LIMIT = 128;
const POWER_FLOOR = 1e-9;
const EPSILON = 1e-6;
const RADIANS = Math.PI / 180;

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

const intensity = ([pr, pi, sr, si]) => pr * pr + pi * pi + sr * sr + si * si;
const scale = (jones, factor) => jones.map((value) => value * factor);
const flipS = ([pr, pi, sr, si]) => [pr, pi, -sr, -si];
const onlyP = ([pr, pi]) => [pr, pi, 0, 0];
const onlyS = ([, , sr, si]) => [0, 0, sr, si];

function polarize([pr, pi, sr, si], angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const re = pr * c + sr * s;
  const im = pi * c + si * s;
  return [re * c, im * c, re * s, im * s];
}

function retard([pr, pi, sr, si], angle, phase) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const fastRe = pr * c + sr * s;
  const fastIm = pi * c + si * s;
  const slowRe = sr * c - pr * s;
  const slowIm = si * c - pi * s;
  const lagRe = slowRe * Math.cos(phase) - slowIm * Math.sin(phase);
  const lagIm = slowRe * Math.sin(phase) + slowIm * Math.cos(phase);
  return [
    fastRe * c - lagRe * s,
    fastIm * c - lagIm * s,
    fastRe * s + lagRe * c,
    fastIm * s + lagIm * c,
  ];
}

// The axis is fixed to the part, so a ray travelling against the normal sees it mirrored.
const seenAxis = (part, dn) => Math.sign(dn) * part.axis * RADIANS;

const pass = (ray, jones = ray.jones) => ({ dx: ray.dx, dy: ray.dy, jones });

const reflect = (ray, { nx, ny }, dn, jones) => ({
  dx: ray.dx - 2 * dn * nx,
  dy: ray.dy - 2 * dn * ny,
  jones,
});

// Ideal thin lens: the slope against the lens axis drops by height / focal length.
function refract(ray, { nx, ny, part }, dn, u) {
  const side = Math.sign(dn);
  const slope = (ray.dy * nx - ray.dx * ny) / Math.abs(dn) - (part.focal ? u / part.focal : 0);
  const dx = side * nx - slope * ny;
  const dy = side * ny + slope * nx;
  const length = Math.hypot(dx, dy);
  return { dx: dx / length, dy: dy / length, jones: ray.jones };
}

// What leaves the clear aperture of each part. Power that does not leave is absorbed there.
const optics = {
  laser: () => [],
  stop: () => [],
  detector: () => [],
  iris: (ray) => [pass(ray)],
  lens: (ray, element, dn, u) => [refract(ray, element, dn, u)],
  mirror: (ray, element, dn) => [reflect(ray, element, dn, flipS(ray.jones))],
  splitter: (ray, element, dn) => {
    const reflectance = clamp(element.part.reflectance, 0, 100) / 100;
    return [
      pass(ray, scale(ray.jones, Math.sqrt(1 - reflectance))),
      reflect(ray, element, dn, scale(flipS(ray.jones), Math.sqrt(reflectance))),
    ];
  },
  pbs: (ray, element, dn) => [
    pass(ray, onlyP(ray.jones)),
    reflect(ray, element, dn, flipS(onlyS(ray.jones))),
  ],
  polarizer: (ray, element, dn) => [pass(ray, polarize(ray.jones, seenAxis(element.part, dn)))],
  quarter: (ray, element, dn) => [pass(ray, retard(ray.jones, seenAxis(element.part, dn), Math.PI / 2))],
  half: (ray, element, dn) => [pass(ray, retard(ray.jones, seenAxis(element.part, dn), Math.PI))],
};

function place(part) {
  if (!Object.hasOwn(optics, part.type)) throw new TypeError(`Unknown part type: ${part.type}`);
  const angle = part.angle * RADIANS;
  return {
    part,
    x: part.x,
    y: part.y,
    nx: Math.cos(angle),
    ny: Math.sin(angle),
    clear: (part.type === 'iris' ? clamp(part.opening, 0, APERTURE) : APERTURE) / 2,
    incident: 0,
    detected: 0,
    low: Infinity,
    high: -Infinity,
  };
}

const toEdge = (position, direction, limit) =>
  direction === 0 ? Infinity : (Math.sign(direction) * limit - position) / direction;

function propagate(elements, source, displayPower, result) {
  const initial = intensity(source.jones);
  const pending = [source];
  for (let index = 0; index < pending.length; index++) {
    const ray = pending[index];
    const power = intensity(ray.jones);
    if (index >= SEGMENT_LIMIT || power < initial * POWER_FLOOR) {
      result.truncated += power;
      continue;
    }

    let reach = Math.max(0, Math.min(toEdge(ray.x, ray.dx, BOARD.x), toEdge(ray.y, ray.dy, BOARD.y)));
    let hit = null;
    let hitDn = 0;
    let hitU = 0;
    for (const element of elements) {
      const dn = ray.dx * element.nx + ray.dy * element.ny;
      if (Math.abs(dn) < EPSILON) continue;
      const distance = ((element.x - ray.x) * element.nx + (element.y - ray.y) * element.ny) / dn;
      if (distance <= EPSILON || distance >= reach) continue;
      const u =
        (ray.y + distance * ray.dy - element.y) * element.nx -
        (ray.x + distance * ray.dx - element.x) * element.ny;
      if (Math.abs(u) > MOUNT / 2) continue;
      reach = distance;
      hit = element;
      hitDn = dn;
      hitU = u;
    }

    const x = ray.x + reach * ray.dx;
    const y = ray.y + reach * ray.dy;
    if (displayPower) {
      result.segments.push({
        x1: ray.x,
        y1: ray.y,
        x2: x,
        y2: y,
        brightness: displayPower * (power / initial),
      });
    }
    if (!hit) {
      result.escaped += power;
      continue;
    }

    hit.incident += power;
    const detector = hit.part.type === 'detector';
    const back = (detector || hit.part.type === 'mirror') && hitDn > 0;
    const blocked = back || hit.clear === 0 || Math.abs(hitU) > hit.clear + EPSILON;
    if (!detector || !blocked) {
      hit.low = Math.min(hit.low, hitU);
      hit.high = Math.max(hit.high, hitU);
    }
    if (blocked) {
      result.absorbed += power;
      continue;
    }
    if (detector) {
      hit.detected += power;
      continue;
    }
    let leaving = 0;
    for (const out of optics[hit.part.type](ray, hit, hitDn, hitU)) {
      const share = intensity(out.jones);
      if (share === 0) continue;
      leaving += share;
      pending.push({ x, y, ...out });
    }
    result.absorbed += power - leaving;
  }
}

export function trace(parts) {
  const elements = parts.map(place);
  const result = { segments: [], escaped: 0, absorbed: 0, truncated: 0 };
  const stride = (SAMPLES - 1) / (SHOWN - 1);

  for (const laser of elements) {
    const { power, axis, width } = laser.part;
    if (laser.part.type !== 'laser' || !(power > 0)) continue;
    const span = clamp(width, 0, APERTURE);
    const polarization = axis * RADIANS;
    for (let i = 0; i < SAMPLES; i++) {
      const offset = (i / (SAMPLES - 1) - 0.5) * span;
      const weight = i === 0 || i === SAMPLES - 1 ? 0.5 : 1;
      const amplitude = Math.sqrt((power * weight) / (SAMPLES - 1));
      const source = {
        x: laser.x - offset * laser.ny,
        y: laser.y + offset * laser.nx,
        dx: laser.nx,
        dy: laser.ny,
        jones: [amplitude * Math.cos(polarization), 0, amplitude * Math.sin(polarization), 0],
      };
      propagate(elements, source, i % stride === 0 ? power : 0, result);
    }
  }

  const readings = new Map(
    elements.map(({ part, incident, detected, low, high }) => [
      part.id,
      { incident, detected, spot: Math.max(0, high - low) },
    ]),
  );
  return { ...result, readings };
}
