// Ray optics in millimetres. x and y span the board, z is height above it.
//
// A part is a circular aperture. Its normal's azimuth is counter-clockwise in degrees.
// A ray carries a Jones vector [Re P, Im P, Re S, Im S] whose squared length is its power in mW.
// For small deflections keep the bench convention: P left of travel, S up.
// Axis angles run from P toward S, using the part normal as the reference direction.

const BOARD = { x: 540, y: 255 };
const APERTURE = 60;
const MOUNT = 70;
const SAMPLES = 1025;
export const SHOWN = 9;
const SEGMENT_LIMIT = 128;
const POWER_FLOOR = 1e-9;
const EPSILON = 1e-6;
const RADIANS = Math.PI / 180;

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

export const intensity = ([pr, pi, sr, si]) => pr * pr + pi * pi + sr * sr + si * si;
const scale = (jones, factor) => jones.map((value) => value * factor);
const flipS = ([pr, pi, sr, si]) => [pr, pi, -sr, -si];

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
      Math.hypot(m.x - ray.x, m.y - ray.y, m.z - ray.z) < EPSILON &&
      Math.hypot(m.dx - ray.dx, m.dy - ray.dy, m.dz - ray.dz) < 1e-9,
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
export const seenAxis = (part, dn = 1) =>
  Math.sign(dn) * ((part.axis ?? 0) * RADIANS + (part.frame?.roll ?? 0));

const pass = (ray, jones = ray.jones) => ({ dx: ray.dx, dy: ray.dy, dz: ray.dz, jones });

const reflect = (ray, { nx, ny, nz }, dn, jones) => ({
  dx: ray.dx - 2 * dn * nx,
  dy: ray.dy - 2 * dn * ny,
  dz: ray.dz - 2 * dn * nz,
  jones,
});

function refract(ray, { x, y, z, part }, dn) {
  const lensPower = part.focal ? Math.abs(dn) / part.focal : 0;
  const dx = ray.dx - lensPower * (ray.x2 - x);
  const dy = ray.dy - lensPower * (ray.y2 - y);
  const dz = ray.dz - lensPower * (ray.z2 - z);
  const length = Math.hypot(dx, dy, dz);
  return { dx: dx / length, dy: dy / length, dz: dz / length, jones: ray.jones };
}

// What leaves the clear aperture of each part. Power that does not leave is absorbed there.
export const optics = {
  laser: () => [],
  stop: () => [],
  detector: () => [],
  iris: (ray) => [pass(ray)],
  phase: (ray, { part }) => [pass(ray, shiftPhase(ray.jones, part.phase * RADIANS))],
  lens: (ray, element, dn) => [refract(ray, element, dn)],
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
  pbs: (ray, element, dn) => {
    const p = polarize(ray.jones, seenAxis(element.part, dn));
    const s = ray.jones.map((value, i) => value - p[i]);
    return [pass(ray, p), reflect(ray, element, dn, flipS(s))];
  },
  polarizer: (ray, element, dn) => [pass(ray, polarize(ray.jones, seenAxis(element.part, dn)))],
  quarter: (ray, element, dn) => [
    pass(ray, retard(ray.jones, seenAxis(element.part, dn), Math.PI / 2)),
  ],
  half: (ray, element, dn) => [pass(ray, retard(ray.jones, seenAxis(element.part, dn), Math.PI))],
};

function freeFrame(part) {
  const mirror = part.type === 'mirror';
  const angle = (part.angle + (mirror ? part.tilt ?? 0 : 0)) * RADIANS;
  const tip = (mirror ? part.tip ?? 0 : 0) * RADIANS;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    nx: c * Math.cos(tip),
    ny: s * Math.cos(tip),
    nz: Math.sin(tip),
    ux: -s,
    uy: c,
    uz: 0,
  };
}

export function place(part) {
  if (!Object.hasOwn(optics, part.type)) throw new TypeError(`Unknown part type: ${part.type}`);
  const aperture = part.clearDiameter ?? APERTURE;
  return {
    part,
    x: part.x,
    y: part.y,
    z: part.height ?? 76,
    ...(part.frame ?? freeFrame(part)),
    radius: (part.outerDiameter ?? MOUNT) / 2,
    clear: (part.type === 'iris' ? clamp(part.opening, 0, aperture) : aperture) / 2,
    incident: 0,
    detected: 0,
    low: Infinity,
    high: -Infinity,
  };
}

export const toEdge = (position, direction, limit) =>
  direction === 0 ? Infinity : (Math.sign(direction) * limit - position) / direction;

function propagate(elements, source, displayPower, result, wavelength, board) {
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
    let radiusSquared = 0;
    for (const element of elements) {
      const dn = ray.dx * element.nx + ray.dy * element.ny + ray.dz * element.nz;
      if (Math.abs(dn) < EPSILON) continue;
      const rx = element.x - ray.x;
      const ry = element.y - ray.y;
      const rz = element.z - ray.z;
      const distance = (rx * element.nx + ry * element.ny + rz * element.nz) / dn;
      if (distance <= EPSILON || distance >= reach) continue;
      const r2 =
        (distance * ray.dx - rx) ** 2 +
        (distance * ray.dy - ry) ** 2 +
        (distance * ray.dz - rz) ** 2;
      if (!element.radius || r2 > element.radius ** 2) continue;
      reach = distance;
      hit = element;
      hitDn = dn;
      radiusSquared = r2;
    }

    const x = ray.x + reach * ray.dx;
    const y = ray.y + reach * ray.dy;
    const z = ray.z + reach * ray.dz;
    const hitU = hit ? (x - hit.x) * hit.ux + (y - hit.y) * hit.uy + (z - hit.z) * hit.uz : 0;
    const detector = hit?.part.type === 'detector';
    const back = (detector || hit?.part.type === 'mirror') && hitDn > 0;
    const blocked = hit && (back || hit.clear === 0 || radiusSquared > (hit.clear + EPSILON) ** 2);
    Object.assign(ray, { x2: x, y2: y, z2: z, hit, hitDn, hitU, blocked });
    if (wavelength) addField(modes, ray, wavelength);
    else modes.push(ray);
    if (!hit || blocked || detector) continue;

    let path = ray.path + reach;
    const { type, focal, piston } = hit.part;
    if (type === 'mirror' && piston) path += (2 * Math.abs(hitDn) * piston) / 1e6;
    if (type === 'lens' && focal) path -= radiusSquared / (2 * focal);
    let { splitters, round } = ray;
    if (wavelength && (type === 'splitter' || type === 'pbs')) {
      if (splitters.includes(hit)) {
        round++;
        splitters = [];
      }
      splitters = [...splitters, hit];
    }
    for (const out of optics[type](ray, hit, hitDn)) {
      if (intensity(out.jones) > 0) pending.push({ x, y, z, path, splitters, round, ...out });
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
        height: ray.z,
        height2: ray.z2,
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

// Fewer samples trade budget accuracy for speed; the shown rays stay the same.
export function trace(parts, board = BOARD, samples = SAMPLES) {
  const elements = parts.map(place);
  const result = { segments: [], escaped: 0, absorbed: 0, truncated: 0 };
  const stride = Math.max(1, Math.round((samples - 1) / (SHOWN - 1)));

  for (const laser of elements) {
    const { power, width } = laser.part;
    if (laser.part.type !== 'laser' || !(power > 0)) continue;
    const span = clamp(width, 0, Math.min(APERTURE, laser.clear * 2));
    const polarization = seenAxis(laser.part);
    for (let i = 0; i < samples; i++) {
      const offset = (i / (samples - 1) - 0.5) * span;
      const weight = i === 0 || i === samples - 1 ? 0.5 : 1;
      const amplitude = Math.sqrt((power * weight) / (samples - 1));
      const source = {
        path: 0,
        splitters: [],
        round: 0,
        x: laser.x + offset * laser.ux,
        y: laser.y + offset * laser.uy,
        z: laser.z + offset * laser.uz,
        dx: laser.nx,
        dy: laser.ny,
        dz: laser.nz,
        jones: [amplitude * Math.cos(polarization), 0, amplitude * Math.sin(polarization), 0],
      };
      propagate(elements, source, i % stride === 0 ? power : 0, result, laser.part.wavelength, board);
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
