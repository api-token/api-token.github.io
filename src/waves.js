import { Quaternion, Vector3 } from 'three';
import { intensity, optics, place, seenAxis, toEdge } from './physics.js';
import { disk, propagate } from './fresnel.js';
import { expose } from './exposure.js';

const direction = ({ dx, dy, dz }) => new Vector3(dx, dy, dz);

function nextSurface(ray, elements, board) {
  const center = board.center ?? 0;
  let nearest = Math.min(
    toEdge(ray.x - center, ray.dx, board.x),
    toEdge(ray.y - center, ray.dy, board.y),
  );
  const d = direction(ray);
  let hit;
  for (const element of elements) {
    const { normal, horizontal, vertical, radius } = element;
    const dn = normal.dot(d);
    if (Math.abs(dn) < 1e-6) continue;
    const offset = new Vector3().subVectors(ray, element);
    const distance = -offset.dot(normal) / dn;
    if (distance <= 1e-6 || distance >= nearest) continue;
    offset.addScaledVector(d, distance);
    const u = offset.dot(horizontal),
      v = offset.dot(vertical);
    const du = d.dot(horizontal),
      dv = d.dot(vertical);
    const projectOntoOptic = (axis) => axis.clone().addScaledVector(d, -axis.dot(normal) / dn);
    const col = projectOntoOptic(ray.fieldU),
      row = projectOntoOptic(ray.fieldV);
    const uu = col.dot(horizontal),
      uv = row.dot(horizontal);
    const vu = col.dot(vertical),
      vv = row.dot(vertical);
    const { size, pitch, curvature, wavelength } = ray.field;
    const half = Math.max(
      (Math.abs(1 + distance * curvature) * size * Math.abs(pitch)) / 2,
      (wavelength * distance) / (2 * Math.abs(pitch)),
    );
    if (
      Math.abs(u) > radius + half * (Math.abs(uu) + Math.abs(uv)) ||
      Math.abs(v) > radius + half * (Math.abs(vu) + Math.abs(vv))
    )
      continue;
    nearest = distance;
    hit = { element, dn, distance, u, v, du, dv, uu, uv, vu, vv };
  }
  return hit;
}

function aperture(ray, { element, u, v, uu, uv, vu, vv }, bypassFloor) {
  const { size, pitch, data } = ray.field;
  const outer = element.radius ** 2;
  const clear = element.clear ** 2;
  const radius2 = (i, j) => {
    const row = (i - size / 2) * pitch;
    const col = (j - size / 2) * pitch;
    const x = u + col * uu + row * uv;
    const y = v + col * vu + row * vv;
    return x * x + y * y;
  };
  let through = 0,
    outside = 0,
    edge = 0,
    bypass;
  for (let i = 0, p = 0; i < size; i++) {
    const border = i < size / 32 || i >= size - size / 32;
    for (let j = 0; j < size; j++, p += 2) {
      const r2 = radius2(i, j);
      const power = data[p] ** 2 + data[p + 1] ** 2;
      if (border || j < size / 32 || j >= size - size / 32) edge += power;
      if (r2 > outer) outside += power;
      else if (clear && r2 <= clear) through += power;
      else data[p] = data[p + 1] = 0;
    }
  }
  if (outside > 0) {
    if (outside > bypassFloor) bypass = new Float64Array(data.length);
    for (let i = 0, p = 0; i < size; i++) {
      for (let j = 0; j < size; j++, p += 2) {
        if (radius2(i, j) <= outer) continue;
        if (bypass) {
          bypass[p] = data[p];
          bypass[p + 1] = data[p + 1];
        }
        data[p] = data[p + 1] = 0;
      }
    }
  }
  return { through, bypass, edge };
}

export const cpuFields = { disk, propagate, aperture, copy: (data) => data.slice() };

function launch(laser, size, fields) {
  const { part, nx, ny } = laser;
  const a = seenAxis(part);
  const r = Math.sqrt(part.power);
  const diameter = Math.min(part.width, laser.clear * 2);
  return {
    x: part.x,
    y: part.y,
    z: laser.z,
    dx: nx,
    dy: ny,
    dz: laser.nz,
    fieldU: laser.horizontal,
    fieldV: laser.vertical,
    jones: [r * Math.cos(a), 0, r * Math.sin(a), 0],
    field: fields.disk(size, diameter, (part.wavelength ?? 632.8) * 1e-6),
    path: 0,
    splitters: [],
    round: 0,
    source: part.id,
  };
}

function follow(laser, elements, board, size, result, fields) {
  const pending = [launch(laser, size, fields)];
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
    const { element, distance, dn, u, v } = hit;
    const { part } = element;
    const { type, focal } = part;
    ray.x += distance * ray.dx;
    ray.y += distance * ray.dy;
    ray.z += distance * ray.dz;
    ray.path += distance;
    fields.propagate(ray.field, distance);
    const strength = intensity(ray.jones);
    const { through, bypass, edge } = fields.aperture(ray, hit, floor / strength);
    // A periodic FFT can wrap light from one edge to the opposite side.
    // Flag appreciable power in the guard band or a poorly sampled pupil.
    const pitch = Math.abs(ray.field.pitch);
    if (
      edge * strength > laser.part.power * 0.001 ||
      (through * strength > floor && 2 * element.clear * Math.abs(dn) < 12 * pitch)
    ) {
      result.undersampled = true;
    }
    if (bypass) pending.push({ ...ray, field: { ...ray.field, data: bypass } });
    if (!through || ((type === 'mirror' || type === 'detector') && dn > 0)) continue;
    if (type === 'detector') {
      // The phase slope at the rim of a collimated disk can exceed
      // Nyquist even when its total power is well resolved.
      if (ray.field.curvature === 0 && ray.path * ray.field.wavelength < laser.part.width * pitch) {
        result.undersampled = true;
      }
      result.arrivals++;
      const { du, dv, uu, uv, vu, vv } = hit;
      element.beams.push({ ...ray, u, v, du, dv, uu, uv, vu, vv });
      continue;
    }
    if (type === 'mirror') ray.path += 2 * Math.abs(dn) * (part.piston ?? 0) * 1e-6;
    if (type === 'lens') {
      if (
        Math.abs(dn) < 0.98 ||
        Math.min(element.clear, laser.part.width / 2) > 0.1 * Math.abs(focal)
      ) {
        result.undersampled = true;
      }
      ray.path -= (u * u + v * v) / (2 * focal);
      ray.field.curvature -= 1 / focal;
    }
    if (type === 'splitter' || type === 'pbs') {
      if (ray.splitters.includes(element)) {
        ray.round++;
        ray.splitters = [];
      }
      ray.splitters = [...ray.splitters, element];
    }
    const outputs = optics[type]({ ...ray, x2: ray.x, y2: ray.y, z2: ray.z }, element, dn);
    for (const [index, out] of outputs.entries()) {
      if (through * intensity(out.jones) < floor) continue;
      const reflected = type === 'mirror' || index === 1;
      const field =
        index === 0 && outputs.length > 1
          ? { ...ray.field, data: fields.copy(ray.field.data) }
          : ray.field;
      let { fieldU, fieldV } = ray;
      if (reflected) {
        fieldU = fieldU.clone().reflect(element.normal);
        fieldV = fieldV.clone().reflect(element.normal);
      } else if (type === 'lens') {
        const turn = new Quaternion().setFromUnitVectors(direction(ray), direction(out));
        fieldU = fieldU.clone().applyQuaternion(turn);
        fieldV = fieldV.clone().applyQuaternion(turn);
      }
      pending.push({ ...ray, ...out, field, fieldU, fieldV });
    }
  }
}

// Follow every laser to the detectors. Return each detector element with the
// beams that reach it, before exposure.
export function traceWaves(parts, board = { x: 540, y: 255 }, size = 512, fields = cpuFields) {
  const elements = parts.map(place);
  for (const e of elements) {
    e.normal = new Vector3(e.nx, e.ny, e.nz);
    e.horizontal = new Vector3(e.ux, e.uy, e.uz);
    e.vertical = new Vector3().crossVectors(e.normal, e.horizontal);
  }
  const detectors = elements.filter((e) => e.part.type === 'detector');
  for (const d of detectors) d.beams = [];
  const result = { limited: false, undersampled: false, arrivals: 0, images: new Map() };
  for (const laser of elements) {
    if (laser.part.type === 'laser' && laser.part.power > 0 && laser.clear > 0) {
      follow(laser, elements, board, size, result, fields);
    }
  }
  return { result, detectors };
}

export function simulateWaves(parts, board, size = 512) {
  const { result, detectors } = traceWaves(parts, board, size);
  for (const d of detectors) {
    const image = expose(d.beams, d.clear, d.beams.length ? size : 128);
    result.undersampled ||= image.undersampled;
    result.images.set(d.part.id, image);
  }
  return result;
}
