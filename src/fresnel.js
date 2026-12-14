// A square, periodic, transverse field. Each complex sample carries sqrt(mW)
// per cell. Keep the spherical phase exp(i*pi*curvature*r²/lambda) separate
// so that even a short lens need not sample thousands of phase wraps.
import FFT from 'fft.js';

function transform(field, inverse) {
  const { data, size } = field;
  const fft = new FFT(size);
  const line = new Float64Array(2 * size);
  const out = new Float64Array(2 * size);
  // Transform one axis and transpose, twice.
  for (let axis = 0; axis < 2; axis++) {
    for (let i = 0; i < size; i++) {
      const start = 2 * i * size;
      line.set(data.subarray(start, start + 2 * size));
      if (inverse) fft.inverseTransform(out, line);
      else fft.transform(out, line);
      data.set(out, start);
    }
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < i; j++) {
        const a = 2 * (i * size + j);
        const b = 2 * (j * size + i);
        const re = data[a],
          im = data[a + 1];
        data[a] = data[b];
        data[a + 1] = data[b + 1];
        data[b] = re;
        data[b + 1] = im;
      }
    }
  }
}

// Multiply by exp(i * factor * (i² + j²)). Use separability to evaluate
// only N sin/cos pairs. A checkerboard shifts the FFT origin by half a grid.
function chirp({ size, data }, factor, centered = false) {
  const cs = new Float64Array(size),
    sn = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const k = centered ? i - size / 2 : Math.min(i, size - i);
    const phase = factor * k * k + (centered ? Math.PI * (i % 2) : 0);
    cs[i] = Math.cos(phase);
    sn[i] = Math.sin(phase);
  }
  for (let i = 0, p = 0; i < size; i++) {
    for (let j = 0; j < size; j++, p += 2) {
      const c = cs[i] * cs[j] - sn[i] * sn[j];
      const s = sn[i] * cs[j] + cs[i] * sn[j];
      const re = data[p],
        im = data[p + 1];
      data[p] = re * c - im * s;
      data[p + 1] = re * s + im * c;
    }
  }
}

export function diskPitch(size, diameter, wavelength) {
  return Math.max(3 * diameter, Math.sqrt(size * wavelength * 1000)) / size;
}

export function disk(size, diameter, wavelength) {
  const data = new Float64Array(2 * size * size);
  const pitch = diskPitch(size, diameter, wavelength);
  const radius = diameter / (2 * pitch);
  let count = 0;
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const x = j - size / 2,
        y = i - size / 2;
      const r2 = x * x + y * y;
      if (r2 > (radius + 1) ** 2) continue;
      // Integrate the top-hat field over boundary cells. A binary sampled
      // circle produces spurious diffraction from a stair-stepped edge.
      let fraction = 1;
      if (r2 > (radius - 1) ** 2) {
        fraction = 0;
        for (let a = -7; a <= 7; a += 2) {
          for (let b = -7; b <= 7; b += 2) {
            if ((x + a / 16) ** 2 + (y + b / 16) ** 2 <= radius ** 2) fraction += 1 / 64;
          }
        }
      }
      data[2 * (i * size + j)] = fraction;
      count += fraction ** 2;
    }
  }
  const norm = 1 / Math.sqrt(count);
  for (let i = 0; i < data.length; i += 2) data[i] *= norm;
  return { data, size, pitch, wavelength, curvature: 0 };
}

export function propagateStep(field, distance) {
  const { pitch, size, wavelength, curvature } = field;
  const m = 1 + distance * curvature;
  const scale = (wavelength * distance) / (size * pitch ** 2);
  if (Math.abs(m) > scale) {
    field.pitch *= m;
    field.curvature /= m;
    return { op: 'far', factor: (-Math.PI * scale) / (m * size), negate: m < 0 };
  }
  field.pitch *= scale;
  field.curvature = 1 / distance;
  return { op: 'near', factor: (Math.PI * m) / (scale * size), negate: false };
}

// Two equivalent factorizations of the paraxial Fresnel integral. A
// negative pitch inverts BOTH axes after crossing a focus. The 2D field
// then acquires a sign change, in addition to its geometric path phase.
export function propagate(field, distance) {
  const { size, data } = field;
  const step = propagateStep(field, distance);
  if (step.op === 'far') {
    // Fresnel scaling theorem: propagate the flat envelope by z/m.
    transform(field, false);
    chirp(field, step.factor);
    transform(field, true);
    if (step.negate) for (let i = 0; i < data.length; i++) data[i] *= -1;
  } else {
    // Near the focus the residual input chirp is Nyquist sampled. A
    // single Fourier transform gives the fine output grid lambda*z/L.
    chirp(field, step.factor, true);
    transform(field, false);
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const p = 2 * (i * size + j);
        const factor = (i + j) % 2 ? -1 / size : 1 / size;
        const re = data[p];
        data[p] = data[p + 1] * factor;
        data[p + 1] = -re * factor;
      }
    }
  }
}
