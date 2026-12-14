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

export const intensity = ([pr, pi, sr, si]) => pr * pr + pi * pi + sr * sr + si * si;
const scale = (jones, factor) => jones.map((value) => value * factor);
const flipS = ([pr, pi, sr, si]) => [pr, pi, -sr, -si];
const onlyP = ([pr, pi]) => [pr, pi, 0, 0];
const onlyS = ([, , sr, si]) => [0, 0, sr, si];

function shiftPhase([pr, pi, sr, si], radians) {
  const c = Math.cos(radians),
    s = Math.sin(radians);
  return [pr * c - pi * s, pr * s + pi * c, sr * c - si * s, sr * s + si * c];
}

// Sum fields for measurement after tracing. One arm may pass through extra splitters
// before meeting the other. Keep each trip around a feedback loop separate.
function addField(modes, ray, wavelength) {
  const match = modes.find(
    (m) =>
      m.hit === ray.hit &&
      m.round === ray.round &&
      Math.hypot(m.x - ray.x, m.y - ray.y) < EPSILON &&
      Math.hypot(m.dx - ray.dx, m.dy - ray.dy) < 1e-9,
  );
  if (!match) {
    modes.push(ray);
    return;
  }
  const phase = (2 * Math.PI * (ray.path - match.path) * 1e6) / wavelength;
  const field = shiftPhase(ray.jones, phase);
  match.jones = match.jones.map((value, i) => value + field[i]);
}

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
export const optics = {
  laser: () => [],
  stop: () => [],
  detector: () => [],
  iris: (ray) => [pass(ray)],
  phase: (ray, { part }) => [pass(ray, shiftPhase(ray.jones, part.phase * RADIANS))],
  lens: (ray, element, dn, u) => [refract(ray, element, dn, u)],
  mirror: (ray, element, dn) => [reflect(ray, element, dn, flipS(ray.jones))],
  splitter: (ray, element, dn) => {
    // A symmetric lossless splitter puts reflection in quadrature with transmission.
    const reflectance = clamp(element.part.reflectance, 0, 100) / 100;
    return [
      pass(ray, scale(ray.jones, Math.sqrt(1 - reflectance))),
      reflect(
        ray,
        element,
        dn,
        shiftPhase(scale(flipS(ray.jones), Math.sqrt(reflectance)), Math.PI / 2),
      ),
    ];
  },
  pbs: (ray, element, dn) => [
    pass(ray, onlyP(ray.jones)),
    reflect(ray, element, dn, flipS(onlyS(ray.jones))),
  ],
  polarizer: (ray, element, dn) => [pass(ray, polarize(ray.jones, seenAxis(element.part, dn)))],
  quarter: (ray, element, dn) => [
    pass(ray, retard(ray.jones, seenAxis(element.part, dn), Math.PI / 2)),
  ],
  half: (ray, element, dn) => [pass(ray, retard(ray.jones, seenAxis(element.part, dn), Math.PI))],
};

export function place(part) {
  if (!Object.hasOwn(optics, part.type)) throw new TypeError(`Unknown part type: ${part.type}`);
  const angle = part.angle * RADIANS;
  return {
    part,
    x: part.x,
    y: part.y,
    nx: Math.cos(angle),
    ny: Math.sin(angle),
    radius: (part.outerDiameter ?? MOUNT) / 2,
    clear: (part.type === 'iris' ? clamp(part.opening, 0, APERTURE) : (part.clearDiameter ?? APERTURE)) / 2,
    incident: 0,
    detected: 0,
    low: Infinity,
    high: -Infinity,
  };
}

export const toEdge = (position, direction, limit) =>
  direction === 0 ? Infinity : (Math.sign(direction) * limit - position) / direction;

function propagate(elements, source, displayPower, result, wavelength, height, board) {
  const initial = intensity(source.jones);
  const center = board.center ?? 0;
  const pending = [source];
  const modes = [];
  for (let index = 0; index < pending.length; index++) {
    const ray = pending[index];
    const power = intensity(ray.jones);
    if (index >= SEGMENT_LIMIT || power < initial * POWER_FLOOR) {
      result.truncated += power;
      continue;
    }

    let reach = Math.max(
      0,
      Math.min(toEdge(ray.x - center, ray.dx, board.x), toEdge(ray.y - center, ray.dy, board.y)),
    );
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
      if (!element.radius || Math.abs(u) > element.radius) continue;
      reach = distance;
      hit = element;
      hitDn = dn;
      hitU = u;
    }

    const x = ray.x + reach * ray.dx;
    const y = ray.y + reach * ray.dy;
    const detector = hit?.part.type === 'detector';
    const back = (detector || hit?.part.type === 'mirror') && hitDn > 0;
    const blocked = hit && (back || hit.clear === 0 || Math.abs(hitU) > hit.clear + EPSILON);
    Object.assign(ray, { x2: x, y2: y, hit, hitDn, hitU, blocked });
    if (wavelength) addField(modes, ray, wavelength);
    else modes.push(ray);
    if (!hit || blocked || detector) continue;

    let path = ray.path + reach;
    const { type, focal, piston } = hit.part;
    if (type === 'mirror' && piston) path += (2 * Math.abs(hitDn) * piston) / 1e6;
    if (type === 'lens' && focal) path -= (hitU * hitU) / (2 * focal);
    let { splitters, round } = ray;
    if (wavelength && (type === 'splitter' || type === 'pbs')) {
      if (splitters.includes(hit)) {
        round++;
        splitters = [];
      }
      splitters = [...splitters, hit];
    }
    for (const out of optics[type](ray, hit, hitDn, hitU)) {
      if (intensity(out.jones) > 0) pending.push({ x, y, path, splitters, round, ...out });
    }
  }

  for (const ray of modes) {
    const { hit, hitDn, hitU, blocked } = ray;
    const power = intensity(ray.jones);
    // Suppress roundoff at a dark port without charging each downstream segment as lost power.
    if (power < initial * 1e-14) continue;
    if (displayPower) {
      result.segments.push({
        x1: ray.x,
        y1: ray.y,
        x2: ray.x2,
        y2: ray.y2,
        height,
        brightness: displayPower * (power / initial),
      });
    }
    if (!hit) {
      result.escaped += power;
      continue;
    }
    hit.incident += power;
    const { type } = hit.part;
    if (type !== 'detector' || !blocked) {
      hit.low = Math.min(hit.low, hitU);
      hit.high = Math.max(hit.high, hitU);
    }
    if (blocked || type === 'laser' || type === 'stop') result.absorbed += power;
    else if (type === 'detector') hit.detected += power;
    else if (type === 'polarizer') {
      const transmitted = polarize(ray.jones, seenAxis(hit.part, hitDn));
      result.absorbed += power - intensity(transmitted);
    }
  }
}

export function trace(parts, board = BOARD) {
  const elements = parts.map(place);
  const result = { segments: [], escaped: 0, absorbed: 0, truncated: 0 };
  const stride = (SAMPLES - 1) / (SHOWN - 1);

  for (const laser of elements) {
    const { power, axis, width } = laser.part;
    if (laser.part.type !== 'laser' || !(power > 0)) continue;
    const height = laser.part.height ?? 76;
    for (const element of elements) {
      const p = element.part;
      if (p.height === undefined) continue;
      const dy = p.height - height;
      const radius = (d) => Math.sqrt(Math.max(0, (d / 2) ** 2 - dy ** 2));
      element.radius = radius(p.outerDiameter);
      element.clear = radius(Math.min(p.clearDiameter, p.opening ?? Infinity));
    }
    const span = clamp(width, 0, Math.min(APERTURE, laser.clear * 2));
    const polarization = axis * RADIANS;
    for (let i = 0; i < SAMPLES; i++) {
      const offset = (i / (SAMPLES - 1) - 0.5) * span;
      const weight = i === 0 || i === SAMPLES - 1 ? 0.5 : 1;
      const amplitude = Math.sqrt((power * weight) / (SAMPLES - 1));
      const source = {
        path: 0,
        splitters: [],
        round: 0,
        x: laser.x - offset * laser.ny,
        y: laser.y + offset * laser.nx,
        dx: laser.nx,
        dy: laser.ny,
        jones: [amplitude * Math.cos(polarization), 0, amplitude * Math.sin(polarization), 0],
      };
      propagate(elements, source, i % stride === 0 ? power : 0, result, laser.part.wavelength, height, board);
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
