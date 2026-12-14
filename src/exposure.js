// Remap the projected field onto detector pixels. Conserve the integrated
// power of each source cell, including when a focus is smaller than a pixel.
function project(beam, grid) {
  const { size, step, x, y } = grid;
  const { field, u, v, uu, uv, vu, vv } = beam;
  const { data, size: n, pitch } = field;
  const width = Math.abs(pitch / step) * Math.hypot(uu, uv),
    height = Math.abs(pitch / step) * Math.hypot(vu, vv);
  const energy = new Float64Array(size * size);
  const re = new Float64Array(size * size),
    im = new Float64Array(size * size);
  for (let i = 0, p = 0; i < n; i++) {
    const sy = (i - n / 2) * pitch;
    for (let j = 0; j < n; j++, p += 2) {
      const a = data[p],
        b = data[p + 1];
      if (a === 0 && b === 0) continue;
      const sx = (j - n / 2) * pitch;
      const cx = size / 2 + (u - x + sx * uu + sy * uv) / step;
      const cy = size / 2 - (v - y + sx * vu + sy * vv) / step;
      const top = cy - height / 2,
        bottom = cy + height / 2;
      const left = cx - width / 2,
        right = cx + width / 2;
      for (let row = Math.max(0, Math.floor(top)); row < bottom && row < size; row++) {
        const dy = Math.min(row + 1, bottom) - Math.max(row, top);
        for (let col = Math.max(0, Math.floor(left)); col < right && col < size; col++) {
          const dx = Math.min(col + 1, right) - Math.max(col, left);
          const fraction = (dx * dy) / (width * height);
          const k = row * size + col;
          energy[k] += fraction * (a * a + b * b);
          re[k] += fraction * a;
          im[k] += fraction * b;
        }
      }
    }
  }
  // Preserve the envelope phase separately from its cell-integrated norm.
  for (let k = 0; k < energy.length; k++) {
    if (!energy[k]) continue;
    const norm = Math.sqrt(energy[k] / (re[k] ** 2 + im[k] ** 2));
    if (Number.isFinite(norm)) {
      re[k] *= norm;
      im[k] *= norm;
    }
  }
  return { ...beam, energy, re, im };
}

const sinc = (x) => (Math.abs(x) < 1e-8 ? 1 : Math.sin(x) / x);

// Carrier phase, including the linear phase ramp across an oblique detector
// and the quadratic phase factored out during propagation.
function phase(beam, x, y) {
  const du = x - beam.u,
    dv = y - beam.v;
  const c = beam.field.curvature;
  const along = du * beam.du + dv * beam.dv;
  return {
    path: along + (c * (du * du + dv * dv - along * along)) / 2,
    dx: beam.du + c * (du - along * beam.du),
    dy: beam.dv + c * (dv - along * beam.dv),
  };
}

// Add the cross term 2 Re(Ea · Eb*) for each coherent pair. Averaging
// the relative phase over a square pixel suppresses unresolved fringes.
function interfere(a, b, grid) {
  const { size, x, y, step, pixels } = grid;
  const [p, q, r, s] = a.jones,
    [t, u, v, w] = b.jones;
  const re = p * t + q * u + r * v + s * w;
  const im = q * t - p * u + s * v - r * w;
  if (!re && !im) return;
  const k = (2 * Math.PI) / a.field.wavelength;
  if (Math.hypot(a.du - b.du, a.dv - b.dv) * step * 2 > a.field.wavelength) {
    grid.undersampled = true;
  }
  for (let i = 0; i < pixels.length; i++) {
    if (!a.energy[i] || !b.energy[i]) continue;
    const px = x + ((i % size) - (size - 1) / 2) * step;
    const py = y - (Math.floor(i / size) - (size - 1) / 2) * step;
    const fa = phase(a, px, py),
      fb = phase(b, px, py);
    const angle = k * (a.path - b.path + fa.path - fb.path);
    const visibility =
      sinc((k * (fa.dx - fb.dx) * step) / 2) * sinc((k * (fa.dy - fb.dy) * step) / 2);
    const real = a.re[i] * b.re[i] + a.im[i] * b.im[i];
    const imag = a.im[i] * b.re[i] - a.re[i] * b.im[i];
    pixels[i] +=
      2 *
      visibility *
      ((real * re - imag * im) * Math.cos(angle) - (real * im + imag * re) * Math.sin(angle));
  }
}

export function detectorGrid(beams, radius, resolution) {
  // Center on the optical footprint when it fits inside the active area.
  // Keep the sampling lattice aligned to the chief ray for a single beam.
  let x = 0,
    y = 0,
    step = (2 * radius) / resolution;
  if (beams.length) {
    x = beams[0].u;
    y = beams[0].v;
    step = Math.max(
      ...beams.map((b) =>
        Math.max(
          Math.abs(b.field.pitch) * (Math.abs(b.uu) + Math.abs(b.uv)) +
            (2 * Math.abs(b.u - x)) / resolution,
          Math.abs(b.field.pitch) * (Math.abs(b.vu) + Math.abs(b.vv)) +
            (2 * Math.abs(b.v - y)) / resolution,
        ),
      ),
    );
    const native = Math.min(...beams.map((b) => Math.abs(b.field.pitch)));
    if (step * resolution > 2 * radius) {
      x = y = 0;
      step = Math.max(native, (2 * radius) / resolution);
    }
  }
  return {
    size: resolution + 1,
    x,
    y,
    step,
    undersampled: beams.some((b) => step > 2 * Math.abs(b.field.pitch)),
  };
}

export function expose(beams, radius, resolution) {
  const framing = detectorGrid(beams, radius, resolution);
  const { size, x, y, step } = framing;
  const pixels = new Float64Array(size * size);
  const grid = { ...framing, pixels };
  const groups = new Map();
  for (const beam of beams) {
    const key = beam.source + '/' + beam.round;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(beam);
  }
  for (const group of groups.values()) {
    const previous = [];
    for (const beam of group) {
      const field = project(beam, grid);
      const strength = beam.jones.reduce((s, a) => s + a * a, 0);
      for (let i = 0; i < pixels.length; i++) pixels[i] += strength * field.energy[i];
      for (const other of previous) interfere(field, other, grid);
      previous.push(field);
    }
  }
  let peak = 0,
    power = 0;
  for (let i = 0; i < pixels.length; i++) {
    power += Math.max(0, pixels[i]);
    pixels[i] = Math.max(0, pixels[i]) / step ** 2;
    peak = Math.max(peak, pixels[i]);
  }
  return { size, pixels, x, y, span: step * size, peak, power, undersampled: grid.undersampled };
}

// Zoom the display around a small focus without changing the integrated
// detector reading. Retain at least 65 samples and room for diffraction rings.
export function frame(image) {
  const { pixels, size, peak, span } = image;
  if (!peak) return image;
  let left = size,
    right = 0,
    top = size,
    bottom = 0;
  for (let i = 0; i < pixels.length; i++) {
    if (pixels[i] < peak * 0.003) continue;
    const row = Math.floor(i / size),
      col = i % size;
    left = Math.min(left, col);
    right = Math.max(right, col);
    top = Math.min(top, row);
    bottom = Math.max(bottom, row);
  }
  const n = Math.max(65, 2 * Math.max(right - left, bottom - top) + 1);
  if (n > size * 0.75) return image;
  const start = (center) => Math.max(0, Math.min(size - n, Math.round(center - (n - 1) / 2)));
  const x = start((left + right) / 2),
    y = start((top + bottom) / 2);
  const crop = new pixels.constructor(n * n);
  for (let row = 0; row < n; row++) {
    const p = (row + y) * size + x;
    crop.set(pixels.subarray(p, p + n), row * n);
  }
  return {
    ...image,
    pixels: crop,
    size: n,
    span: (span * n) / size,
    x: image.x + ((x - (size - n) / 2) * span) / size,
    y: image.y - ((y - (size - n) / 2) * span) / size,
  };
}
