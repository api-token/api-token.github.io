// Wave envelopes travel with their chief ray. u is along the surface tangent
// (-ny, nx), v points up. The transverse horizontal coordinate reverses at
// each reflection. Light outside a mount continues along the original path.
import { intensity, optics, place, toEdge } from './physics.js';
import { disk, propagate } from './fresnel.js';
import { expose } from './exposure.js';

function nextSurface(ray, elements, board) {
  const center = board.center ?? 0;
  let nearest = Math.min(
    toEdge(ray.x - center, ray.dx, board.x),
    toEdge(ray.y - center, ray.dy, board.y),
  );
  let hit;
  for (const element of elements) {
    const { x, y, nx, ny, radius } = element;
    const dn = nx * ray.dx + ny * ray.dy;
    if (Math.abs(dn) < 1e-7) continue;
    const z = ((x - ray.x) * nx + (y - ray.y) * ny) / dn;
    if (z <= 1e-6 || z >= nearest) continue;
    const u = (ray.y + z * ray.dy - y) * nx - (ray.x + z * ray.dx - x) * ny;
    const v = ray.height + z * ray.slope - (element.part.height ?? 76);
    const { size, pitch, curvature, wavelength } = ray.field;
    const half = Math.max(
      (Math.abs(1 + z * curvature) * size * Math.abs(pitch)) / 2,
      (wavelength * z) / (2 * Math.abs(pitch)),
    );
    if (Math.abs(u * dn) > radius * Math.abs(dn) + half || Math.abs(v) > radius + half) continue;
    nearest = z;
    hit = { element, dn, z, u, v };
  }
  return hit;
}

function aperture(ray, { element, dn, u, v }) {
  const { size, pitch, data } = ray.field;
  const outer = element.radius ** 2;
  const clear = Math.min(element.clear, (element.part.clearDiameter ?? 60) / 2) ** 2;
  let through = 0,
    outside = 0,
    edge = 0,
    bypass;
  for (let i = 0, p = 0; i < size; i++) {
    const y = v + (i - size / 2) * pitch;
    const border = i < size / 32 || i >= size - size / 32;
    for (let j = 0; j < size; j++, p += 2) {
      const x = u + ((j - size / 2) * pitch * ray.parity) / dn;
      const r2 = x * x + y * y;
      const power = data[p] ** 2 + data[p + 1] ** 2;
      if (border || j < size / 32 || j >= size - size / 32) edge += power;
      if (r2 > outer) {
        outside += power;
        bypass ??= new Float64Array(data.length);
        bypass[p] = data[p];
        bypass[p + 1] = data[p + 1];
      } else if (clear && r2 <= clear) {
        through += power;
        continue;
      }
      data[p] = data[p + 1] = 0;
    }
  }
  return { through, outside, bypass, edge };
}

function launch(laser, size) {
  const { part, nx, ny } = laser;
  const a = (part.axis * Math.PI) / 180;
  const r = Math.sqrt(part.power);
  return {
    x: part.x,
    y: part.y,
    height: part.height ?? 76,
    dx: nx,
    dy: ny,
    slope: 0,
    jones: [r * Math.cos(a), 0, r * Math.sin(a), 0],
    field: disk(size, Math.min(part.width, laser.clear * 2), (part.wavelength ?? 632.8) * 1e-6),
    path: 0,
    parity: 1,
    splitters: [],
    round: 0,
    source: part.id,
  };
}

function follow(laser, elements, board, size, result) {
  const pending = [launch(laser, size)];
  const floor = laser.part.power * 1e-7;
  let steps = 0;
  while (pending.length) {
    const ray = pending.pop();
    const hit = nextSurface(ray, elements, board);
    if (!hit) continue;
    if (++steps > 96 || pending.length > 12 || result.arrivals >= 24) {
      result.limited = true;
      break;
    }
    const { element, z, dn, u, v } = hit;
    const { part } = element;
    const { type, focal } = part;
    ray.x += z * ray.dx;
    ray.y += z * ray.dy;
    ray.height += z * ray.slope;
    const length = z * Math.hypot(1, ray.slope);
    ray.path += length;
    propagate(ray.field, length);
    const { through, outside, bypass, edge } = aperture(ray, hit);
    const strength = intensity(ray.jones);
    // A periodic FFT can wrap light from one edge to the opposite side.
    // Flag appreciable power in the guard band or a poorly sampled pupil.
    const pitch = Math.abs(ray.field.pitch);
    if (
      edge * strength > laser.part.power * 0.001 ||
      (through * strength > floor && 2 * element.clear * Math.abs(dn) < 12 * pitch)
    ) {
      result.undersampled = true;
    }
    if (outside * strength > floor) {
      pending.push({ ...ray, field: { ...ray.field, data: bypass } });
    }
    if (!through || ((type === 'mirror' || type === 'detector') && dn > 0)) continue;
    if (type === 'detector') {
      // The phase slope at the rim of a collimated disk can exceed
      // Nyquist even when its total power is well resolved.
      if (ray.field.curvature === 0 && ray.path * ray.field.wavelength < laser.part.width * pitch) {
        result.undersampled = true;
      }
      result.arrivals++;
      element.beams.push({ ...ray, u, v, dn, tangent: ray.dy * element.nx - ray.dx * element.ny });
      continue;
    }
    if (type === 'mirror') ray.path += 2 * Math.abs(dn) * (part.piston ?? 0) * 1e-6;
    if (type === 'lens') {
      if (
        Math.abs(dn) < 0.98 ||
        Math.abs(ray.slope) > 0.1 ||
        Math.min(element.clear, laser.part.width / 2) > 0.1 * Math.abs(focal)
      ) {
        result.undersampled = true;
      }
      ray.path -= (u * u + v * v) / (2 * focal);
      ray.slope -= v / focal;
      ray.field.curvature -= 1 / focal;
    }
    if (type === 'splitter' || type === 'pbs') {
      if (ray.splitters.includes(element)) {
        ray.round++;
        ray.splitters = [];
      }
      ray.splitters = [...ray.splitters, element];
    }
    const outputs = optics[type](ray, element, dn, u);
    for (const [index, out] of outputs.entries()) {
      if (through * intensity(out.jones) < floor) continue;
      const reflected = type === 'mirror' || index === 1;
      const field =
        index === 0 && outputs.length > 1
          ? { ...ray.field, data: ray.field.data.slice() }
          : ray.field;
      pending.push({ ...ray, ...out, field, parity: reflected ? -ray.parity : ray.parity });
    }
  }
}

export function simulateWaves(parts, board = { x: 540, y: 255 }, size = 512) {
  const elements = parts.map(place);
  const detectors = elements.filter((e) => e.part.type === 'detector');
  for (const d of detectors) d.beams = [];
  const result = { limited: false, undersampled: false, arrivals: 0, images: new Map() };
  for (const laser of elements) {
    if (laser.part.type === 'laser' && laser.part.power > 0 && laser.clear > 0) {
      follow(laser, elements, board, size, result);
    }
  }
  for (const d of detectors) {
    const image = expose(d.beams, d.clear, d.beams.length ? size : 128);
    result.undersampled ||= image.undersampled;
    result.images.set(d.part.id, image);
    d.beams = [];
  }
  return result;
}
