import { traceWaves } from './waves.js';
import { diskPitch, propagateStep } from './fresnel.js';
import { detectorGrid, expose } from './exposure.js';

export { detectorGrid };

const SIZES = [64, 128, 256, 512];
const REDUCTION_PARTS = 64;
const SCRATCH = 0;
const POST_NONE = 0;
const POST_NEGATE = 1;
const POST_NEAR = 2;
// Uniform bytes per dispatch, the dynamic offset alignment.
const BLOCK = 256;
const ROUNDS = 8;

function recorder(measured) {
  const ops = [];
  let handles = 0;
  let apertures = 0;
  return {
    ops,
    disk(size, diameter, wavelength) {
      const pitch = diskPitch(size, diameter, wavelength);
      const data = ++handles;
      ops.push({ op: 'disk', data, radius: diameter / (2 * pitch) });
      return { data, size, pitch, wavelength, curvature: 0 };
    },
    propagate(field, distance) {
      ops.push({ ...propagateStep(field, distance), data: field.data });
    },
    aperture(ray, { element, u, v, uu, uv, vu, vv }, bypassFloor) {
      const id = element.part.id;
      const known = measured[apertures++];
      const { through = 1, outside = 0, edge = 0 } = known?.id === id ? known : {};
      const { data, pitch } = ray.field;
      const bypass = outside > 0 && outside > bypassFloor ? ++handles : undefined;
      ops.push({
        op: 'aperture',
        data,
        bypass,
        id,
        geometry: {
          u,
          v,
          ax: pitch * uu,
          bx: pitch * uv,
          ay: pitch * vu,
          by: pitch * vv,
          outer: element.radius ** 2,
          clear: element.clear ** 2,
        },
      });
      return { through: element.clear > 0 ? through : 0, bypass, edge };
    },
    copy(data) {
      const to = ++handles;
      ops.push({ op: 'copy', data, to });
      return to;
    },
  };
}

export function planWaves(parts, board, size, measured = []) {
  const fields = recorder(measured);
  const { result, detectors } = traceWaves(parts, board, size, fields);
  const arrivals = detectors.map((d) => d.beams.map((beam) => beam.field.data));
  return { ops: fields.ops, result, detectors, signature: JSON.stringify([fields.ops, arrivals]) };
}

function carrier(beam, x, y) {
  const ex = x - beam.u,
    ey = y - beam.v;
  const c = beam.field.curvature;
  const a = beam.du,
    b = beam.dv;
  const xx = c * (1 - a * a),
    yy = c * (1 - b * b),
    xy = c * a * b;
  return {
    path: a * ex + b * ey + (xx * ex * ex + yy * ey * ey - 2 * xy * ex * ey) / 2,
    gx: a + xx * ex - xy * ey,
    gy: b + yy * ey - xy * ex,
    xx,
    yy,
    xy,
  };
}

// The coherent pairs that exposure.js interfere() adds. Each pair has 16
// terms: beam indices and Jones product, then its relative phase in cycles
// and the two sinc arguments of its visibility, as polynomials in pixel
// offsets from the grid centre. Reduce the constant phase in float64,
// because arm lengths differ by millions of wavelengths.
export function coherentPairs(beams, { x, y, step }) {
  const groups = new Map();
  for (const [index, beam] of beams.entries()) {
    const key = beam.source + '/' + beam.round;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(index);
  }
  const pairs = [];
  let undersampled = false;
  for (const group of groups.values()) {
    for (const [n, later] of group.entries()) {
      for (const earlier of group.slice(0, n)) {
        const a = beams[later],
          b = beams[earlier];
        const [p, q, r, s] = a.jones,
          [t, u, v, w] = b.jones;
        const re = p * t + q * u + r * v + s * w;
        const im = q * t - p * u + s * v - r * w;
        if (!re && !im) continue;
        const lambda = a.field.wavelength;
        if (Math.hypot(a.du - b.du, a.dv - b.dv) * step * 2 > lambda) undersampled = true;
        const fa = carrier(a, x, y),
          fb = carrier(b, x, y);
        const cycles = (((a.path - b.path) % lambda) + fa.path - fb.path) / lambda;
        const linear = step / lambda,
          quadratic = (step * step) / lambda;
        const half = (Math.PI * step) / lambda;
        const gx = fa.gx - fb.gx,
          gy = fa.gy - fb.gy;
        const xx = fa.xx - fb.xx,
          yy = fa.yy - fb.yy,
          xy = fa.xy - fb.xy;
        pairs.push([
          ...[later, earlier, re, im],
          ...[cycles - Math.round(cycles), gx * linear, gy * linear, (xx / 2) * quadratic],
          ...[(yy / 2) * quadratic, -xy * quadratic, half * gx, half * step * xx],
          ...[-half * step * xy, half * gy, -half * step * xy, half * step * yy],
        ]);
      }
    }
  }
  return { pairs, undersampled };
}

// Run the beam tree until a replay with the measured aperture powers records
// the program that ran. `execute` resolves to { measured, images } or null.
export async function settleWaves(parts, board, size, execute, guesses = []) {
  let plan = planWaves(parts, board, size, guesses);
  for (let round = 0; round < ROUNDS; round++) {
    const run = await execute(plan);
    if (!run) return null;
    const replay = planWaves(parts, board, size, run.measured);
    if (replay.signature === plan.signature) {
      const { result } = replay;
      for (const [id, image] of run.images) {
        result.undersampled ||= image.undersampled;
        result.images.set(id, image);
      }
      return { result, measured: run.measured };
    }
    plan = replay;
  }
  return null;
}

function chirpTable(op, n) {
  const table = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    const k = op.op === 'near' ? i - n / 2 : Math.min(i, n - i);
    const phase = op.factor * k * k + (op.op === 'near' ? Math.PI * (i % 2) : 0);
    table[2 * i] = Math.cos(phase);
    table[2 * i + 1] = Math.sin(phase);
  }
  return table;
}

function projection({ field: { pitch }, u, v, uu, uv, vu, vv }, { size, x, y, step }) {
  const jx = (pitch * uu) / step,
    ix = (pitch * uv) / step;
  const jy = (-pitch * vu) / step,
    iy = (-pitch * vv) / step;
  const det = jx * iy - ix * jy;
  return {
    cx: size / 2 + (u - x) / step,
    cy: size / 2 - (v - y) / step,
    jx,
    ix,
    jy,
    iy,
    w: Math.abs(pitch / step) * Math.hypot(uu, uv),
    h: Math.abs(pitch / step) * Math.hypot(vu, vv),
    m00: iy / det,
    m01: -ix / det,
    m10: -jy / det,
    m11: jx / det,
  };
}

function compile(plan, n) {
  const n2 = n * n,
    g = n + 1,
    g2 = g * g;
  const last = new Map();
  for (const [k, op] of plan.ops.entries()) if (op.op !== 'disk') last.set(op.data, k);
  for (const d of plan.detectors) for (const beam of d.beams) last.set(beam.field.data, Infinity);
  const slots = new Map();
  const free = [];
  let count = SCRATCH + 1;
  const define = (handle) => {
    const slot = free.pop() ?? count++;
    slots.set(handle, slot);
    return slot * n2;
  };
  const at = (handle) => slots.get(handle) * n2;

  const dispatches = [];
  const dispatch = (kernel, params, x, y = 1) => dispatches.push({ kernel, params, x, y });
  const tables = [twiddles(n)];
  let tableLength = n / 2;
  const table = (op) => {
    tables.push(chirpTable(op, n));
    tableLength += n;
    return tableLength - n;
  };
  const fft = (src, dst, { inverse = 0, post = POST_NONE, pre = -1, mid = -1 } = {}) =>
    dispatch('fft', { src, dst, inverse, post, pre, mid }, n);
  const transpose = (src, dst) => dispatch('transpose', { src, dst }, n / 16, n / 16);

  const apertures = plan.ops.filter((op) => op.op === 'aperture');
  const diskSums = apertures.length * REDUCTION_PARTS;
  let aperture = 0;
  for (const [k, op] of plan.ops.entries()) {
    if (op.op === 'disk' && last.has(op.data)) {
      const { radius } = op;
      const dst = define(op.data);
      dispatch(
        'disk',
        { dst, sums: diskSums, radius2: radius ** 2, inner2: (radius - 1) ** 2, outer2: (radius + 1) ** 2 },
        REDUCTION_PARTS,
      );
      dispatch('scale', { dst, sums: diskSums }, REDUCTION_PARTS);
    } else if (op.op === 'far') {
      const s = at(op.data);
      fft(s, s);
      transpose(s, SCRATCH);
      fft(SCRATCH, SCRATCH, { mid: table(op) });
      transpose(SCRATCH, s);
      fft(s, s, { inverse: 1, post: op.negate ? POST_NEGATE : POST_NONE });
    } else if (op.op === 'near') {
      const s = at(op.data);
      fft(s, s, { pre: table(op) });
      transpose(s, SCRATCH);
      fft(SCRATCH, SCRATCH, { post: POST_NEAR });
      transpose(SCRATCH, s);
    } else if (op.op === 'aperture') {
      const bypass = last.has(op.bypass) ? define(op.bypass) : -1;
      dispatch(
        'aperture',
        { data: at(op.data), sums: aperture++ * REDUCTION_PARTS, bypass, ...op.geometry },
        REDUCTION_PARTS,
      );
    } else if (op.op === 'copy' && last.has(op.to)) {
      dispatch('copy', { src: at(op.data), dst: define(op.to) }, n2 / 256);
    }
    if (last.get(op.data) === k) free.push(slots.get(op.data));
  }

  const images = [];
  const terms = [];
  let pixels = 0;
  let beams = 0;
  for (const d of plan.detectors) {
    const { id } = d.part;
    if (!d.beams.length) {
      const image = expose([], d.clear, 128);
      images.push({ id, image: { ...image, pixels: Float32Array.from(image.pixels) } });
      continue;
    }
    const grid = detectorGrid(d.beams, d.clear, n);
    const { pairs, undersampled } = coherentPairs(d.beams, grid);
    for (const [b, beam] of d.beams.entries()) {
      const tiles = Math.ceil(g / 16);
      dispatch(
        'project',
        { src: at(beam.field.data), dst: b * g2, ...projection(beam, grid) },
        tiles,
        tiles,
      );
    }
    const offset = terms.length / 4;
    for (const beam of d.beams)
      terms.push(
        beam.jones.reduce((s, a) => s + a * a, 0),
        0,
        0,
        0,
      );
    for (const pair of pairs) terms.push(...pair);
    dispatch(
      'combine',
      { dst: pixels, beams: d.beams.length, pairs: pairs.length, terms: offset, step2: grid.step ** 2 },
      Math.ceil(g2 / 256),
    );
    images.push({ id, grid, offset: pixels, undersampled: grid.undersampled || undersampled });
    pixels += g2;
    beams = Math.max(beams, d.beams.length);
  }
  return {
    dispatches,
    tables: concat(tables),
    terms: new Float32Array(terms),
    ids: apertures.map((op) => op.id),
    images,
    slots: count,
    pixels,
    beams,
  };
}

const concat = (arrays) => {
  const out = new Float32Array(arrays.reduce((sum, a) => sum + a.length, 0));
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
};

function twiddles(n) {
  const table = new Float32Array(n);
  for (let k = 0; k < n / 2; k++) {
    table[2 * k] = Math.cos((2 * Math.PI * k) / n);
    table[2 * k + 1] = -Math.sin((2 * Math.PI * k) / n);
  }
  return table;
}

const KERNELS = {
  disk: {
    params: [
      ['dst', 'u32'],
      ['sums', 'u32'],
      ['radius2', 'f32'],
      ['inner2', 'f32'],
      ['outer2', 'f32'],
    ],
    code: /* wgsl */ `
@compute @workgroup_size(256)
fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) t: u32) {
  var total = 0.0;
  for (var k = t; k < N * N / REDUCTION_PARTS; k += 256u) {
    let i = wg.x * (N / REDUCTION_PARTS) + k / N;
    let j = k % N;
    let x = f32(j) - f32(N / 2u);
    let y = f32(i) - f32(N / 2u);
    let r2 = x * x + y * y;
    var fraction = 0.0;
    if (r2 <= p.outer2) {
      fraction = 1.0;
      if (r2 > p.inner2) {
        fraction = 0.0;
        for (var a = -7; a <= 7; a += 2) {
          for (var b = -7; b <= 7; b += 2) {
            let dx = x + f32(a) / 16.0;
            let dy = y + f32(b) / 16.0;
            if (dx * dx + dy * dy <= p.radius2) { fraction += 1.0 / 64.0; }
          }
        }
      }
    }
    fields[p.dst + i * N + j] = vec2f(fraction, 0.0);
    total += fraction * fraction;
  }
  let sum = reduce(t, vec4f(total, 0.0, 0.0, 0.0));
  if (t == 0u) { sums[p.sums + wg.x] = sum; }
}`,
  },
  scale: {
    params: [
      ['dst', 'u32'],
      ['sums', 'u32'],
    ],
    code: /* wgsl */ `
@compute @workgroup_size(256)
fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) t: u32) {
  var count = 0.0;
  for (var k = 0u; k < REDUCTION_PARTS; k++) { count += sums[p.sums + k].x; }
  let norm = 1.0 / sqrt(count);
  for (var k = t; k < N * N / REDUCTION_PARTS; k += 256u) {
    fields[p.dst + wg.x * (N * N / REDUCTION_PARTS) + k] *= norm;
  }
}`,
  },
  fft: {
    params: [
      ['src', 'u32'],
      ['dst', 'u32'],
      ['inverse', 'u32'],
      ['post', 'u32'],
      ['pre', 'i32'],
      ['mid', 'i32'],
    ],
    code: /* wgsl */ `
var<workgroup> line: array<vec2f, N>;
fn reversed(i: u32) -> u32 { return reverseBits(i) >> (32u - LOG); }
fn chirp(table: i32, row: u32, col: u32) -> vec2f {
  return cmul(tables[u32(table) + row], tables[u32(table) + col]);
}
fn transform(t: u32, inverse: bool) {
  for (var width = 1u; width < N; width <<= 1u) {
    let pos = t & (width - 1u);
    let i0 = 2u * t - pos;
    let i1 = i0 + width;
    var w = tables[pos * (N / 2u / width)];
    if (inverse) { w.y = -w.y; }
    let a = line[i0];
    let b = cmul(w, line[i1]);
    line[i0] = a + b;
    line[i1] = a - b;
    workgroupBarrier();
  }
}
@compute @workgroup_size(N / 2u)
fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) t: u32) {
  let row = wg.x;
  for (var k = 0u; k < 2u; k++) {
    let col = t + k * (N / 2u);
    var value = fields[p.src + row * N + col];
    if (p.pre >= 0) { value = cmul(value, chirp(p.pre, row, col)); }
    line[reversed(col)] = value;
  }
  workgroupBarrier();
  transform(t, p.inverse != 0u);
  if (p.mid >= 0) {
    let a = cmul(line[t], chirp(p.mid, row, t));
    let b = cmul(line[t + N / 2u], chirp(p.mid, row, t + N / 2u));
    workgroupBarrier();
    line[reversed(t)] = a;
    line[reversed(t + N / 2u)] = b;
    workgroupBarrier();
    transform(t, true);
  }
  let scale = select(1.0, 1.0 / f32(N), p.inverse != 0u || p.mid >= 0);
  for (var k = 0u; k < 2u; k++) {
    let col = t + k * (N / 2u);
    var value = line[col] * scale;
    if (p.post == POST_NEGATE) { value = -value; }
    if (p.post == POST_NEAR) {
      let sign = select(1.0, -1.0, ((row + col) & 1u) == 1u);
      value = vec2f(value.y, -value.x) * (sign / f32(N));
    }
    fields[p.dst + row * N + col] = value;
  }
}`,
  },
  transpose: {
    params: [
      ['src', 'u32'],
      ['dst', 'u32'],
    ],
    code: /* wgsl */ `
var<workgroup> tile: array<vec2f, 272>;
@compute @workgroup_size(16, 16)
fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) l: vec3u) {
  tile[l.y * 17u + l.x] = fields[p.src + (wg.y * 16u + l.y) * N + wg.x * 16u + l.x];
  workgroupBarrier();
  fields[p.dst + (wg.x * 16u + l.y) * N + wg.y * 16u + l.x] = tile[l.x * 17u + l.y];
}`,
  },
  aperture: {
    params: [
      ['data', 'u32'],
      ['sums', 'u32'],
      ['bypass', 'i32'],
      ['u', 'f32'],
      ['v', 'f32'],
      ['ax', 'f32'],
      ['bx', 'f32'],
      ['ay', 'f32'],
      ['by', 'f32'],
      ['outer', 'f32'],
      ['clear', 'f32'],
    ],
    code: /* wgsl */ `
@compute @workgroup_size(256)
fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) t: u32) {
  let band = N / 32u;
  var total = vec4f(0.0);
  for (var k = t; k < N * N / REDUCTION_PARTS; k += 256u) {
    let i = wg.x * (N / REDUCTION_PARTS) + k / N;
    let j = k % N;
    let row = f32(i) - f32(N / 2u);
    let col = f32(j) - f32(N / 2u);
    let x = p.u + col * p.ax + row * p.bx;
    let y = p.v + col * p.ay + row * p.by;
    let r2 = x * x + y * y;
    let index = i * N + j;
    let value = fields[p.data + index];
    let power = dot(value, value);
    if (i < band || i >= N - band || j < band || j >= N - band) { total.z += power; }
    var kept = vec2f(0.0);
    var outside = vec2f(0.0);
    if (r2 > p.outer) {
      total.y += power;
      outside = value;
    } else if (p.clear > 0.0 && r2 <= p.clear) {
      total.x += power;
      kept = value;
    }
    fields[p.data + index] = kept;
    if (p.bypass >= 0) { fields[u32(p.bypass) + index] = outside; }
  }
  let sum = reduce(t, total);
  if (t == 0u) { sums[p.sums + wg.x] = sum; }
}`,
  },
  copy: {
    params: [
      ['src', 'u32'],
      ['dst', 'u32'],
    ],
    code: /* wgsl */ `
@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3u) {
  fields[p.dst + id.x] = fields[p.src + id.x];
}`,
  },
  project: {
    params: [
      ['src', 'u32'],
      ['dst', 'u32'],
      ['cx', 'f32'],
      ['cy', 'f32'],
      ['jx', 'f32'],
      ['ix', 'f32'],
      ['jy', 'f32'],
      ['iy', 'f32'],
      ['w', 'f32'],
      ['h', 'f32'],
      ['m00', 'f32'],
      ['m01', 'f32'],
      ['m10', 'f32'],
      ['m11', 'f32'],
    ],
    code: /* wgsl */ `
fn span(a: f32, b: f32, lo: vec2f, hi: vec2f) -> vec2i {
  let low = min(a * lo.x, a * hi.x) + min(b * lo.y, b * hi.y);
  let high = max(a * lo.x, a * hi.x) + max(b * lo.y, b * hi.y);
  let limit = f32(N / 2u);
  return vec2i(
    i32(clamp(floor(low) - 1.0, -limit, limit)),
    i32(clamp(ceil(high) + 1.0, -limit - 1.0, limit - 1.0)),
  );
}
@compute @workgroup_size(16, 16)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let col = id.x;
  let row = id.y;
  if (col >= G || row >= G) { return; }
  let px = f32(col);
  let py = f32(row);
  let lo = vec2f(px - 0.5 * p.w - p.cx, py - 0.5 * p.h - p.cy);
  let hi = vec2f(px + 1.0 + 0.5 * p.w - p.cx, py + 1.0 + 0.5 * p.h - p.cy);
  let cols = span(p.m00, p.m01, lo, hi);
  let rows = span(p.m10, p.m11, lo, hi);
  var energy = 0.0;
  var sum = vec2f(0.0);
  for (var ci = rows.x; ci <= rows.y; ci++) {
    for (var cj = cols.x; cj <= cols.y; cj++) {
      let x = p.cx + p.jx * f32(cj) + p.ix * f32(ci);
      let y = p.cy + p.jy * f32(cj) + p.iy * f32(ci);
      let left = x - 0.5 * p.w;
      let right = x + 0.5 * p.w;
      let top = y - 0.5 * p.h;
      let bottom = y + 0.5 * p.h;
      let dx = min(px + 1.0, right) - max(px, left);
      let dy = min(py + 1.0, bottom) - max(py, top);
      if (dx > 0.0 && dy > 0.0) {
        let cell = u32(ci + i32(N / 2u)) * N + u32(cj + i32(N / 2u));
        let value = fields[p.src + cell];
        let fraction = dx * dy / ((right - left) * (bottom - top));
        energy += fraction * dot(value, value);
        sum += fraction * value;
      }
    }
  }
  let norm2 = dot(sum, sum);
  if (norm2 > energy * 1e-30) { sum *= sqrt(energy / norm2); }
  projected[p.dst + row * G + col] = vec4f(energy, sum, 0.0);
}`,
  },
  combine: {
    params: [
      ['dst', 'u32'],
      ['beams', 'u32'],
      ['pairs', 'u32'],
      ['terms', 'u32'],
      ['step2', 'f32'],
    ],
    code: /* wgsl */ `
const TAU = 6.283185307179586;
fn sinc(x: f32) -> f32 {
  let x2 = x * x;
  if (x2 < 0.25) { return 1.0 - x2 / 6.0 * (1.0 - x2 / 20.0 * (1.0 - x2 / 42.0 * (1.0 - x2 / 72.0))); }
  let turns = x / TAU;
  return sin(TAU * (turns - round(turns))) / x;
}
@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x;
  if (k >= G * G) { return; }
  var sum = 0.0;
  for (var b = 0u; b < p.beams; b++) {
    sum += terms[p.terms + b].x * projected[b * G * G + k].x;
  }
  let xp = f32(k % G) - f32(N / 2u);
  let yp = f32(N / 2u) - f32(k / G);
  for (var q = 0u; q < p.pairs; q++) {
    let base = p.terms + p.beams + 4u * q;
    let t0 = terms[base];
    let t1 = terms[base + 1u];
    let t2 = terms[base + 2u];
    let t3 = terms[base + 3u];
    let a = projected[u32(t0.x) * G * G + k];
    let b = projected[u32(t0.y) * G * G + k];
    if (a.x == 0.0 || b.x == 0.0) { continue; }
    let cycles = t1.x + xp * (t1.y + t1.w * xp + t2.y * yp) + yp * (t1.z + t2.x * yp);
    let angle = TAU * (cycles - round(cycles));
    let visibility = sinc(t2.z + t2.w * xp + t3.x * yp) * sinc(t3.y + t3.z * xp + t3.w * yp);
    let real = a.y * b.y + a.z * b.z;
    let imag = a.z * b.y - a.y * b.z;
    sum += 2.0 * visibility *
      ((real * t0.z - imag * t0.w) * cos(angle) - (real * t0.w + imag * t0.z) * sin(angle));
  }
  pixels[p.dst + k] = max(sum, 0.0) / p.step2;
}`,
  },
};

const shader = (n, { params, code }) => /* wgsl */ `
const N = ${n}u;
const LOG = ${Math.log2(n)}u;
const G = ${n + 1}u;
const REDUCTION_PARTS = ${REDUCTION_PARTS}u;
const POST_NEGATE = ${POST_NEGATE}u;
const POST_NEAR = ${POST_NEAR}u;
struct Params { ${params.map(([name, type]) => `${name}: ${type}`).join(', ')} }
@group(0) @binding(0) var<storage, read_write> fields: array<vec2f>;
@group(0) @binding(1) var<uniform> p: Params;
@group(0) @binding(2) var<storage, read> tables: array<vec2f>;
@group(0) @binding(3) var<storage, read_write> sums: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> projected: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> pixels: array<f32>;
@group(0) @binding(6) var<storage, read> terms: array<vec4f>;
fn cmul(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
var<workgroup> partial: array<vec4f, 256>;
fn reduce(t: u32, value: vec4f) -> vec4f {
  partial[t] = value;
  workgroupBarrier();
  for (var s = 128u; s > 0u; s >>= 1u) {
    if (t < s) { partial[t] += partial[t + s]; }
    workgroupBarrier();
  }
  return partial[0];
}
${code}`;

// Resolve to a solver, or null without a hardware WebGPU adapter. solve()
// resolves to null for a frame it cannot run, and throws once the device fails.
export async function createGpuWaveSolver() {
  const adapter = await globalThis.navigator?.gpu?.requestAdapter({
    powerPreference: 'high-performance',
  });
  if (!adapter || adapter.info?.isFallbackAdapter || adapter.isFallbackAdapter) return null;
  const { maxStorageBufferBindingSize, maxBufferSize } = adapter.limits;
  const device = await adapter.requestDevice({
    requiredLimits: { maxStorageBufferBindingSize, maxBufferSize },
  });
  let lost = false;
  device.lost.then(() => (lost = true));
  const storage = { type: 'storage' };
  const layout = device.createBindGroupLayout({
    entries: [
      storage,
      { type: 'uniform', hasDynamicOffset: true },
      { type: 'read-only-storage' },
      storage,
      storage,
      storage,
      { type: 'read-only-storage' },
    ].map((buffer, binding) => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer })),
  });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  const STORAGE = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
  const usages = {
    fields: STORAGE,
    params: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    tables: STORAGE,
    sums: STORAGE,
    projected: STORAGE,
    pixels: STORAGE,
    terms: STORAGE,
    staging: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  };
  const buffers = {};
  let bindGroup = null;
  let pipelines = null;
  let size = 0;
  let measured = [];

  function release() {
    for (const buffer of Object.values(buffers)) buffer.destroy();
    for (const name of Object.keys(buffers)) delete buffers[name];
    bindGroup = null;
  }

  async function prepare(n) {
    if (size === n) return;
    release();
    const built = await Promise.all(
      Object.entries(KERNELS).map(async ([name, body]) => [
        name,
        await device.createComputePipelineAsync({
          layout: pipelineLayout,
          compute: { module: device.createShaderModule({ code: shader(n, body) }) },
        }),
      ]),
    );
    pipelines = Object.fromEntries(built);
    size = n;
  }

  function reserve(name, bytes) {
    const have = buffers[name];
    if (have && have.size >= bytes) return;
    have?.destroy();
    const grown = Math.ceil((have ? Math.max(bytes, have.size * 1.5) : bytes) / 16) * 16;
    const limit =
      name === 'staging' || name === 'params'
        ? device.limits.maxBufferSize
        : maxStorageBufferBindingSize;
    buffers[name] = device.createBuffer({ size: Math.min(grown, limit), usage: usages[name] });
    bindGroup = null;
  }

  async function execute(plan, n) {
    const program = compile(plan, n);
    const images = new Map();
    if (!program.dispatches.length) {
      for (const { id, image } of program.images) images.set(id, image);
      return { measured: [], images };
    }
    const g2 = (n + 1) ** 2;
    const sumBytes = program.ids.length * REDUCTION_PARTS * 16;
    const bytes = {
      fields: program.slots * n * n * 8,
      params: program.dispatches.length * BLOCK,
      tables: program.tables.byteLength,
      sums: (program.ids.length + 1) * REDUCTION_PARTS * 16,
      projected: Math.max(1, program.beams) * g2 * 16,
      pixels: Math.max(1, program.pixels) * 4,
      terms: Math.max(16, program.terms.byteLength),
      staging: Math.max(16, sumBytes + program.pixels * 4),
    };
    for (const [name, need] of Object.entries(bytes)) {
      const limit =
        name === 'staging' || name === 'params'
          ? device.limits.maxBufferSize
          : maxStorageBufferBindingSize;
      if (need > limit) return null;
    }
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    for (const [name, need] of Object.entries(bytes)) reserve(name, need);
    bindGroup ??= device.createBindGroup({
      layout,
      entries: ['fields', 'params', 'tables', 'sums', 'projected', 'pixels', 'terms'].map(
        (name, binding) => ({
          binding,
          resource: { buffer: buffers[name], ...(name === 'params' && { size: BLOCK }) },
        }),
      ),
    });
    const params = new ArrayBuffer(bytes.params);
    const u32 = new Uint32Array(params),
      i32 = new Int32Array(params),
      f32 = new Float32Array(params);
    for (const [k, d] of program.dispatches.entries()) {
      const start = (k * BLOCK) / 4;
      for (const [offset, [name, type]] of KERNELS[d.kernel].params.entries()) {
        const view = type === 'f32' ? f32 : type === 'u32' ? u32 : i32;
        view[start + offset] = d.params[name];
      }
    }
    device.queue.writeBuffer(buffers.params, 0, params);
    device.queue.writeBuffer(buffers.tables, 0, program.tables);
    if (program.terms.length) device.queue.writeBuffer(buffers.terms, 0, program.terms);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    for (const [k, d] of program.dispatches.entries()) {
      pass.setPipeline(pipelines[d.kernel]);
      pass.setBindGroup(0, bindGroup, [k * BLOCK]);
      pass.dispatchWorkgroups(d.x, d.y);
    }
    pass.end();
    const { staging } = buffers;
    if (sumBytes) encoder.copyBufferToBuffer(buffers.sums, 0, staging, 0, sumBytes);
    if (program.pixels) {
      encoder.copyBufferToBuffer(buffers.pixels, 0, staging, sumBytes, program.pixels * 4);
    }
    device.queue.submit([encoder.finish()]);
    const [errors] = await Promise.all([
      Promise.all([device.popErrorScope(), device.popErrorScope()]),
      staging.mapAsync(GPUMapMode.READ, 0, bytes.staging),
    ]);
    try {
      const error = errors.find(Boolean);
      if (error) throw new Error(`WebGPU: ${error.message}`);
      const data = staging.getMappedRange(0, bytes.staging);
      const sums = new Float32Array(data, 0, sumBytes / 4);
      const measured = program.ids.map((id, k) => {
        let through = 0,
          outside = 0,
          edge = 0;
        for (let i = k * REDUCTION_PARTS * 4; i < (k + 1) * REDUCTION_PARTS * 4; i += 4) {
          through += sums[i];
          outside += sums[i + 1];
          edge += sums[i + 2];
        }
        return { id, through, outside, edge };
      });
      for (const { id, image, grid, offset, undersampled } of program.images) {
        if (image) {
          images.set(id, image);
          continue;
        }
        const pixels = new Float32Array(data, sumBytes + offset * 4, g2).slice();
        let power = 0,
          peak = 0;
        for (let i = 0; i < pixels.length; i++) {
          power += pixels[i];
          if (pixels[i] > peak) peak = pixels[i];
        }
        const { size, x, y, step } = grid;
        const span = step * size;
        images.set(id, { size, pixels, x, y, span, peak, power: power * step ** 2, undersampled });
      }
      return { measured, images };
    } finally {
      staging.unmap();
    }
  }

  return {
    async solve(parts, board, n = 512) {
      if (lost) throw new Error('WebGPU device lost');
      if (!SIZES.includes(n)) return null;
      await prepare(n);
      const settled = await settleWaves(parts, board, n, (plan) => execute(plan, n), measured);
      if (!settled) return null;
      measured = settled.measured;
      return settled.result;
    },
    dispose() {
      lost = true;
      release();
      device.destroy();
    },
  };
}
