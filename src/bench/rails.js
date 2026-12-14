import { end } from './axialParts.js';

// RLA rail runs along local X. Carriers bear on the upper dovetail surface.
// Use the table counterbores, not the transverse end taps, to locate the rail.
export const rails = {};
for (const metric of [true, false]) {
  const pitch = metric ? 25 : 25.4;
  for (const size of [3, 6, 12, 18, 24]) {
    const code =
      'RLA' +
      (metric ? String(size * 25).padStart(3, '0') + '/M' : String(size).padStart(2, '0') + '00');
    const length = pitch * size;
    const offsets = Array.from({ length: size - 1 }, (_, i) => [pitch * (i + 1 - size / 2), 0]);
    const sockets = [];
    // Starting positions for picking. The actual slide is continuous.
    for (let i = 0; i < size; i++)
      for (const x of i ? [(-i * pitch) / 2, (i * pitch) / 2] : [0])
        sockets.push({
          type: 'dovetail',
          x,
          y: 9.525,
          z: 0,
          label: 'RLA · ' + +x.toFixed(2) + ' mm',
        });
    rails[code] = {
      name: length.toFixed(1) + ' mm dovetail rail',
      kind: 'rail',
      length,
      width: 19.05,
      origin: code === 'RLA1200' ? [2.06362, 12.03291, -12.49949] : [0, -5.08, 0],
      rotationXYZ: [0, 90, 0],
      sockets,
      pattern: {
        offsets,
        thread: metric ? 'M6' : '1/4-20',
        label: offsets.length + ' rail holes · ' + pitch + ' mm pitch',
      },
    };
  }
}
for (const [code, length, origin] of [
  ['RC1', 25.4, [12.7, 5.969, -18.8976]],
  ['RC2', 50.8, [0, 5.969, 12.7]],
  ['RC2/M', 50.8, [25.4, 5.969, 12.7]],
  ['RC4', 15.24, [0, -1.778, -3.0988]],
]) {
  const threads = code === 'RC4' ? ['M4', '8-32'] : ['M6', '1/4-20'];
  const sockets = [{ type: 'counterbore', threads, x: 0, y: 9.525, z: 0, label: 'Center' }];
  if (length === 50.8) {
    const pitch = code === 'RC2' ? 12.7 : 12.4968;
    for (const x of [-pitch, pitch])
      sockets.push({
        type: code === 'RC2' ? '8-32' : 'M4',
        x,
        y: 9.525,
        z: 0,
        label: x < 0 ? 'Left' : 'Right',
      });
  }
  rails[code] = {
    kind: 'carrier',
    name: 'Dovetail rail carrier',
    origin,
    length,
    rest: 5.969,
    sockets,
  };
}
for (const n of [5, 7, 9, 11]) {
  const y = n < 9 ? -16.80383 : -36.80383;
  rails['RCA' + n] = {
    kind: 'carrier',
    name: 'Dovetail rail cage plate',
    origin: [-14.44755, y, 11.9373],
    rotationXYZ: [0, 90, 0],
    length: 8.89,
    rest: 5.461,
    sockets: [],
  };
}

// Construction rails stand on one of the tapped end holes. XT95 has
// two concentric squares of M6 taps; the intermediate holes are dowel seats.
for (const [code, length, origin] of [
  ['XT34-200', 199.9996, [-24.70257, -16.08497, -91.12123]],
  ['XT34-500', 499.999, [-12.4968, -12.4968, 0]],
  ['XT34-1000', 999.998, [-71.06213, 10.01079, -484.3862]],
  ['XT66-100', 100, [-45.69357, 47.64662, 44.67784]],
  ['XT66-200', 199.9996, [77.14821, 84.24545, 36.90058]],
  ['XT66-500', 499.999, [130.92449, 274.61599, 124.91729]],
  ['XT66-750', 750.0112, [230.52487, 363.00503, 217.09358]],
  ['XT66-1000', 999.998, [444.59424, 604.03089, 135.42546]],
  ['XT95-250', 250, [-63.28653, -12.90714, -120.85356]],
  ['XT95-500', 499.999, [-39.09748, -41.41006, -239.25284]],
  ['XT95-750', 749.935, [-57.16129, -29.43057, -362.8275]],
  ['XT95-1000', 999.998, [-31.496, -31.496, 0]],
  ['XT95-1500', 1499.997, [-53.39958, -26.12589, -742.08866]],
  ['XT95-2000', 1999.996, [-53.48796, -17.45108, -997.93505]],
  ['XT95B-66', 66, [-7.57138, -53.70796, -30.53422]],
  ['XT95B-300', 300, [-25.84876, -29.5985, -154.26911]],
  ...[250, 350, 400, 500, 600].map((n) => ['XT95B-' + n, n, [-74.27434, -3.38579, 0]]),
]) {
  const wide = code.startsWith('XT95');
  const base = wide ? 'M6' : 'M3';
  const pitch = wide ? 62.992 : code.startsWith('XT34') ? 24.9936 : 48.006;
  const sockets = [];
  for (const d of wide ? [0, 10.5029] : [0])
    for (const x of [-d, pitch + d])
      for (const z of [d, -pitch - d])
        sockets.push({ x, y: length, z, type: base, label: [x, z].join(', ') + ' mm' });
  rails[code] = {
    kind: 'riser',
    name: 'Construction rail',
    base,
    origin,
    rotateX: -90,
    length,
    sockets,
  };
}

// The wider rails use the existing table joint. RLA carriers do not fit.
// Use the slots on either side of the center bore for the XR series.
for (const [code, origin, distances, rotationXYZ] of [
  ['XR25DR', [108.24533, 115.76491, 189.75957], [50, 100], [0, 0, 0]],
  ['XR25DR2', [4.69921, -21.1325, 7.63233], [50]],
  ['XR25DR3', [-7.09616, -2.81361, 1.411], [50, 100, 175, 225]],
  ['XRN25DR', [6.04329, -4.47896, -4.39109], [50, 100]],
  ['XRN25DR2', [13.65888, -4.06262, -8.69879], [50]],
  ['XRN25DR3', [20.63986, -13.63841, -5.87071], [50, 100, 175, 225]],
  ['XT34SD-750', [-25.32045, 21.98872, 0.00403], [125, 250], [0, 90, -90]],
  ['XT66SD-250', [0.92343, -16.82133, 6.86178], [50, 100]],
  ['XT66SD-500', [-2.45454, -2.31101, -1.20721], [125]],
  ['XT66SD-750', [-2.93527, -1.41807, -1.55359], [125, 250]],
]) {
  const offsets = [
    [0, 0],
    ...distances.flatMap((d) => [
      [-d, 0],
      [d, 0],
    ]),
  ];
  rails[code] = {
    kind: 'adapter',
    name: 'Table-mounted dovetail rail',
    origin,
    rotationXYZ: rotationXYZ ?? [0, 90, 0],
    pattern: { thread: 'M6', offsets, label: offsets.length + ' × M6 rail screws' },
    sockets: [],
  };
}

for (const [code, half] of [
  ['SM1E34-500', 256.413],
  ['SM1E34-1000', 506.349],
]) {
  rails[code] = {
    kind: 'tube',
    name: 'SM1 extension tube',
    length: 2 * half,
    diameter: 34.036,
    rest: 17.018,
    origin: [134.90152, 65.45281, 0],
    rotationXYZ: [0, 90, 0],
    sockets: [end('SM1', -half, 0), end('SM1', half, 0)],
  };
}

// RCA1 can join a 30 mm cage independently of its XT66 rail clamp.
const holes = [];
for (const y of [-15, 15])
  for (const z of [-15, 15])
    holes.push({
      type: 'rod',
      rod: 'ER',
      x: -4.445,
      y,
      z,
      spacing: 30,
      label: [y, z].join(', ') + ' mm',
    });
rails.RCA1 = {
  kind: 'adapter',
  name: '30 mm cage plate',
  rotationXYZ: [0, 90, 0],
  origin: [28.46021, 24.29388, 53.13573],
  rest: 20.32,
  cage: { y: 0, depth: 8.89, spacing: 30, rod: 'ER', holes },
  sockets: [...holes, end('SM1', -4.445, 0), end('SM1', 4.445, 0)],
};

// Rail clamps also accept hardware on their exposed tapped faces. Using
// that face as the datum keeps these parts out of the RLA carrier joint.
const invert = [180, 0, 0];
for (const [code, origin, rotationXYZ] of [
  ['XT34HP', [-11.43, 0.1905, 0], [0, 0, 90]],
  ['XT34HP/M', [-11.43, 0.1905, 0], [0, 0, 90]],
  ['XT66DE1', [0, -7.874, -9.9949]],
  ['XT66DM1', [0, -7.874, -9.9949]],
  ['XT66P2', [16.256, 28.9687, -5.588], [-90, 0, 0]],
  ['XT66P2/M', [0.0127, 5.588, -12.4968], invert],
  ['XT95P11', [0, 0, 0], invert],
  ['XT95P11/M', [0, 0, 0], invert],
  ['XT95P12', [-5.79831, 8.83119, 3.34123], invert],
  ['XT95P12/M', [-59.7123, 33.3149, 15.15704], invert],
  ['XT95P4', [31.496, 6.35, 31.496], invert],
  ['XT95RC1', [18.16941, -9.96812, 1.11926]],
  ['XT95RC1/M', [18.16941, -9.96812, 0.91926]],
  ['XT95RC2', [43.39627, 45.10572, 105.53291]],
  ['XT95RC2/M', [43.39627, 45.10572, 105.33291]],
  ['XT95RC3', [-23.34514, -12.04982, 21.7732]],
  ['XT95RC3/M', [-23.34514, -12.04982, 21.5732]],
  ['XT95RC4', [-23.34514, -12.04982, 21.7732]],
  ['XT95RC4/M', [-23.34514, -12.04982, 21.5732]],
  ['XR25-R1', [0, 16.54631, 0], invert],
  ['XR25-R1/M', [0, 16.54631, 0], invert],
  ['XRN-R1', [0, 16.50802, 0], invert],
  ['XRN-R1/M', [0, 16.50802, 0], invert],
  ['XR25-RC1', [-5.97043, 16.83041, -1.20579], invert],
  ['XR25-RC1/M', [-5.87043, 16.83041, -1.30579], invert],
]) {
  const metric = code.endsWith('/M') || code === 'XT66DM1' || code === 'XT95P4';
  rails[code] = {
    kind: 'adapter',
    name: 'Tapped rail accessory',
    base: metric ? 'M6' : '1/4-20',
    origin,
    rotationXYZ,
    sockets: [],
  };
}

const side = [0, 0, -90];
for (const [code, origin, rotationXYZ] of [
  ['XR25-RB', [-40.9575, 0.6183, 0], [0, 0, 90]],
  ['XRN-RB', [-27.7495, 0.25782, 0], [0, 0, 90]],
  ['XRN-RB/M', [-27.7495, 0.25782, 0], [0, 0, 90]],
  ['XR25-RC2', [41.33676, 10.98041, -7.55579], side],
  ['XR25-RC2/M', [41.33676, 10.98041, -7.55579], side],
  ['XR25-RC3', [41.33676, 10.47025, -1.20579], side],
  ['XR25-RC3/M', [41.33676, 10.47025, -1.30579], side],
  ['XR25-RC4', [0.37957, 16.82861, 5.14421], invert],
  ['XR25-RC4/M', [0.37957, 16.82861, 4.94101], invert],
  ['XR25N', [70.88167, -12.71442, -4.18565], side],
  ['XR25N/M', [70.88167, -12.71442, -4.28565], side],
  ['XR25N1', [70.88167, -12.71442, -16.88565], side],
  ['XR25N1/M', [70.88167, -12.71442, -16.78565], side],
  ['XRN25-RC1', [25.38761, 2.5908, -6.35], invert],
  ['XRN25-RC1/M', [11.8237, 6.2484, -6.2484], invert],
  ['XRN25-RC2', [0, 2.5908, -12.7], invert],
  ['XRN25-RC2/M', [-13.1699, 6.2484, -12.4968], invert],
  ['XRN25-RC3', [27.7495, 0.4064, -6.35], side],
  ['XRN25-RC3/M', [27.7495, 0.4064, -6.2484], side],
  ['XRN25-RC4', [-2.4778, 2.5908, -15], invert],
  ['XRN25-RC4/M', [6.52795, 2.5908, -16.46905], invert],
]) {
  rails[code] = {
    kind: 'adapter',
    name: 'Post-mounted rail accessory',
    base: code.endsWith('/M') ? 'M4' : code === 'XRN25-RC4' ? '4-40' : '8-32',
    origin,
    rotationXYZ,
    sockets: [],
  };
}

for (const [code, origin, dx, dz] of [
  ['XT66P1', [0, 0, 0], 25, 37.5],
  ['XT66P3', [-4.68394, -5.43828, 3.14647], 25, 37.5],
  ['XT95P13/M', [10.84025, 12.74993, 118.45504], 37.5, 25],
  ['XR25-RP1', [55.0037, -0.254, -37.8714], 50.8, 25.4],
  ['XR25-RP1/M', [27.45474, -18.92819, -9.4409], 50, 25],
  ['XRN25-RP1', [42.4942, -0.254, -25.3746], 38.1, 12.7],
  ['XRN25-RP1/M', [27.81805, 24.20113, 73.16971], 37.5, 12.5],
]) {
  const thread = code.startsWith('XR') && !code.endsWith('/M') ? '1/4-20' : 'M6';
  const offsets = [-dx, dx].flatMap((x) => [
    [x, -dz],
    [x, dz],
  ]);
  const sockets = [];
  if (code.startsWith('XR')) {
    const narrow = code.startsWith('XRN');
    const y = narrow ? 23.0124 : 23.00003;
    for (const z of narrow ? [-dz / 2, dz / 2] : [0])
      sockets.push({ x: 0, y, z, type: thread, label: z + ' mm' });
  }
  rails[code] = {
    kind: 'adapter',
    name: 'Rail mounting plate',
    origin,
    pattern: { thread, offsets, label: '4 × ' + thread + ' mounting slots' },
    sockets,
  };
}

// Each side of the guide has a pair of slots staggered by half a pitch.
// Use the two outer slots in the same row.
for (const [code, origin, d, thread] of [
  ['XE25DK1', [250.68375, -201.35, 16.4132], 241.3, '1/4-20'],
  ['XE25DK1/M', [-1.143, 6.35, 187.6171], 237.5, 'M6'],
]) {
  rails[code] = {
    kind: 'adapter',
    name: 'Sliding door frame',
    origin,
    pattern: {
      thread,
      offsets: [
        [-d, 0],
        [d, 0],
      ],
      label: 'Two guide slots',
    },
    sockets: [],
  };
}

// The cube takes the inner XT95 end pattern. The box covers bolt to the
// outer pattern. The first tap is the datum, not the empty extrusion center.
for (const [code, origin, pitch] of [
  ['XT95C1', [-31.496, -31.496, -47.498], 62.992],
  ['XT95B50', [-41.28526, -45.37282, -59.30916], 83.9978],
  ['XT95B100', [-48.92618, -43.17843, -103.03622], 83.9978],
]) {
  rails[code] = {
    kind: 'adapter',
    name: 'XT95 end attachment',
    origin,
    rotateX: -90,
    pattern: {
      thread: 'M6',
      offsets: [
        [0, 0],
        [pitch, 0],
        [0, -pitch],
        [pitch, -pitch],
      ],
      label: '4 × M6 on XT95 end',
    },
    sockets: [],
  };
}

export function carrierJoint(parent, socket, part) {
  if (part.kind !== 'carrier') return null;
  const maximum = (parent.length - part.length) / 2;
  if (Math.abs(socket.x) > maximum) return null;
  return {
    locked: true,
    claims: [],
    span: part.length,
    screw: 'RLA dovetail clamp',
    seat: { ...socket, x: 0 },
    target: socket,
    slide: {
      axis: 'x',
      minimum: -maximum,
      maximum,
      initial: socket.x,
      label: 'Rail position (mm)',
    },
  };
}
