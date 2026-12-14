export const supports = {};

const large = ['M6', '1/4-20'];
const small = ['M4', '8-32'];
const mini = ['M3', '4-40'];
const counterbore = (threads = large) => ({ type: 'counterbore', threads });
const stud = (thread) => ({ type: 'stud', thread, label: thread + ' stud' });

// Both CR1A plates have a through tap inside a recessed underside.
// The 20 mm radius bearing ring requires a broad support under the tap.
for (const suffix of ['', '/M']) {
  const sockets = [];
  function taps(xs, zs, type) {
    for (const x of xs)
      for (const z of zs) sockets.push({ x, y: 7.62, z, type, label: [x, -z].join(', ') + ' mm' });
  }
  taps([-5.6388, 5.6642], [0], '4-40');
  taps([-12.7, 12.7], [-6.35, 6.35], suffix ? 'M3' : '4-40');
  if (suffix) taps([-8.09261, 8.09261], [-15.54575, 15.54575], 'M4');
  supports['CR1A' + suffix] = {
    kind: 'adapter',
    name: 'Rotation stage adapter plate',
    base: suffix ? 'M6' : '1/4-20',
    origin: [0, -3.81, 0],
    rim: 20,
    footRadius: 21.59,
    sockets,
  };
}

// Four of the shelf taps are already occupied by the BA2 mounting screws.
for (const suffix of ['', '/M']) {
  const height = suffix ? 13.175 : 12.7;
  const thread = suffix ? 'M6' : '1/4-20';
  const pitch = suffix ? 25 : 25.4;
  const sockets = (xs, zs, type = thread) =>
    xs.flatMap((x) =>
      zs.map((z) => ({
        x,
        y: height + 3.175,
        z,
        type,
        label: [x, -z].join(', ') + ' mm',
      })),
    );
  const both = (r) => [-r, r];
  const center = suffix ? 124.9934 : 127;
  for (const code of ['S913', 'S913A']) {
    supports[code + suffix] = {
      name: 'Instrumentation shelf',
      kind: 'adapter',
      pillarOnly: true,
      origin: [0, height, 0],
      rotateX: 180,
      rest: 7.747,
      sockets: [
        ...sockets(both(center), [0]),
        ...sockets([...both(center - pitch / 2), ...both(center + pitch / 2)], both(pitch)),
      ],
    };
  }
  supports['S1418' + suffix] = {
    name: 'Instrumentation shelf',
    kind: 'adapter',
    pillarOnly: true,
    origin: [0, -height, 0],
    rest: suffix ? 7.397 : 7.747,
    sockets: [
      ...sockets(both(suffix ? 175.006 : 177.8), both(suffix ? 125.0188 : 127)),
      ...sockets(both(134.874), [suffix ? 146.05 : 139.7], suffix ? 'M4' : '8-32'),
      ...sockets(suffix ? [-46.8376, 88.1126] : [], [127.381, 164.6936], 'M3'),
    ],
  };
}

// One slot over a board tap, with the center mounting hole along local +X.
// The STEP datum below is the underside at the *mounting hole*, before
// offsetting to the slot. Several drawings put the counterbore on +Z.
function plate(code, center, height, distance, rotationXYZ, pitch = 0, hole = counterbore()) {
  const origin = [...center];
  origin[rotationXYZ?.[1] === 90 ? 2 : 0] -= distance;
  const sockets = [];
  function add(dx, dz, fit) {
    const label = dx || dz ? [dx, dz].join(', ') + ' mm' : 'Center';
    sockets.push({ x: distance + dx, y: height, z: dz, label, ...fit });
  }
  if (hole) {
    add(0, 0, hole);
    if (pitch) for (const z of [-pitch, pitch]) add(0, z, hole);
  }
  supports[code] = {
    kind: 'base',
    name: 'Slotted mounting base',
    slot: true,
    origin,
    rotationXYZ,
    sockets,
  };
  return add;
}

const downZ = [90, 0, 0];
const alongZ = [0, 90, 0];
for (const [code, center, height, rotation] of [
  ['BA1', [0, 0, 0.381], 9.525, downZ],
  ['BA1/M-P5', [0, -5, 0], 10],
  ['BA1L', [0, 0, 0], 9.525],
  ['BA1R', [-7.44255, -9.25538, -2.54963], 9.525, downZ],
  ['BA1R/M', [0, -5, 0], 10],
  ['BA1S', [18.6232, -1.83745, 4.89573], 9.525, downZ],
  ['BA1S/M', [-6.21749, 14.99007, 6.57145], 10.0076, downZ],
  ['BA1SL', [56.89591, 44.11794, 60.695], 9.525, downZ],
  ['BA1SL/M', [53.1657, 45.01372, 63.79609], 10, downZ],
  ['BA1SR', [16.00964, -2.01783, 2.30508], 9.525, downZ],
  ['BA1SR/M', [17.78, 0, 0], 10.0076],
  ['BA1SV', [17.78, 0, 0], 9.525, downZ],
  ['BA1SV/M', [17.78, -5, 0], 10],
  ['BA1V', [0, 0, 0.381], 9.525, downZ],
  ['BA1V/M', [0, -5, 0], 10],
])
  plate(code, center, height, 25, rotation);

// BA2A1 and A2 are counterbored from beneath. Only A3 is tapped.
// The small dowel holes and the BA2R rail alignment holes are not post seats.
for (const [code, center, height, hole] of [
  ['BA2', [-49.06301, 2.52584, 0.5746], 9.525],
  ['BA2/M', [0, -5.1905, 0], 10],
  ['BA2R', [0, -0.381, 25.4], 9.525],
  ['BA2R/M', [0, -5.1905, 0], 10],
  ['BA2A1', [16.81593, -32.56622, 9.00531], 12.5, counterbore(small)],
  ['BA2A1/M', [13.90643, -22.19065, 3.49161], 12.5, counterbore(small)],
  ['BA2A2', [3.82768, -32.75486, 15.9872], 12.5],
  ['BA2A2/M', [-8.29863, -2.00545, 1.49539], 12.5],
  ['BA2A3', [-14.66167, -0.23785, 3.58425], 12.7, { type: '8-32' }],
  ['BA2A3/M', [5.15557, -13.89019, 2.47011], 12.5, { type: 'M4' }],
  ['BA3', [-0.78333, -2.94678, -0.82023], 9.525],
  ['BA3/M', [0, -5, 0], 10],
]) {
  const metric = code.endsWith('/M');
  const rotation = metric && code.startsWith('BA2') ? alongZ : undefined;
  const spacing = code === 'BA2R/M' ? 12.5 : 12.4968;
  plate(code, center, height, metric ? 25 : 25.4, rotation, metric ? spacing : 12.7, hole);
}
supports.BA2V = supports.BA2R;
supports['BA2V/M'] = supports['BA2/M'];
for (const code of ['BA1', 'BA1S', 'BA1S/M', 'BA2', 'BA2/M'])
  supports[code + '-P5'] = supports[code];

// Keep the adjustable stud at the supplied CAD position.
plate('BA2T2', [-80.91741, 0, 25.4], 9.525, 25.4, undefined, 0, stud('1/4-20'));
plate('BA2T2/M', [37.4904, 25, 0], 10, 24.9904, [-90, 0, 0], 0, stud('M6'));

for (const [code, center] of [
  ['BA2L', [-11.10003, 4.49979, -0.43533]],
  ['BA2L/M', [-8.0906, 2.97841, -1.15111]],
  ['BA4', [-18.81021, 19.17273, -6.33535]],
  ['BA4/M', [11.98432, -16.64664, 1.5886]],
]) {
  const metric = code.endsWith('/M');
  const wide = code.startsWith('BA4');
  const p = metric ? 12.5 : 12.7;
  const add = plate(code, center, metric ? 10 : 9.525, (wide ? 4 : 3) * p, undefined, p);
  for (const x of [-p, p]) {
    for (const z of [0, -p, p]) {
      add(x, z, counterbore());
      // The four outside corners on the imperial plate are 6-32.
      if (metric || !z) add(2 * x, z, { type: metric ? 'M4' : '8-32' });
    }
    if (wide)
      for (const z of [-2 * p, -p, 0, p, 2 * p]) add(z, 2 * x, { type: metric ? 'M6' : '1/4-20' });
  }
}

// BA2S5 has plain center through holes. S6–8 recess the screw head underneath.
// All four have six tapped holes on either side of the center row.
for (const [code, center, height] of [
  ['BA2S5', [-6.52829, -2.84095, 3.21794], 6.35],
  ['BA2S5/M', [-5.49387, -13.03508, 9.6318], 6.25],
  ['BA2S6', [-6.17601, -8.91103, 4.99892], 12.7],
  ['BA2S6/M', [-4.2329, -8.36564, 3.67098], 12.5],
  ['BA2S7', [-11.23353, -17.71072, 9.33199], 25.4],
  ['BA2S7/M', [-0.55438, -23.28732, 7.62129], 25],
  ['BA2S8', [-5.99826, -38.42786, 12.01613], 50.8],
  ['BA2S8/M', [-11.27034, -46.2677, 20.39617], 50],
]) {
  const metric = code.endsWith('/M');
  const p = metric ? 12.4968 : 12.7;
  const add = plate(code, center, height, 2 * p, undefined, p, height < 7 ? null : counterbore());
  for (const x of [p, -p])
    for (const z of [0, -p, p]) add(x, z, { type: metric ? 'M6' : '1/4-20' });
}

plate('PB1', [23.60306, 28.04763, 48.13526], 10.16, 25.273);
plate('PB2', [25.74994, 21.73049, 47.25511], 12.7, 25, undefined, 0, { type: '1/4-20' });
plate('PB2/M', [21.43353, 25.20188, 47.17441], 12.7, 25, undefined, 0, { type: 'M6' });

// The flat CL3 seats directly on the table. Put the slot screw 25 mm
// from the through tap so its head clears the component on the tap.
for (const [code, origin, type] of [
  ['CL3', [-7.96951, 22.49229, -11.12823], '1/4-20'],
  ['CL3/M', [4.3002, -3.88682, 0.3188], 'M6'],
  ['CL3V-P5', [5.95, -4.699, 0], '1/4-20'],
  ['CL3V/M-P5', [5.95, -4.699, 0], 'M6'],
]) {
  supports[code] = {
    kind: 'base',
    name: 'Compact table clamp',
    slot: true,
    origin,
    sockets: [{ x: -25, y: 9.398, z: 0, type, label: 'Through tap' }],
  };
}
supports['CL3-P5'] = supports.CL3;
supports['CL3/M-P5'] = supports['CL3/M'];

// Use the horizontal leg only. Keep the outer row clear of the upright
// and the AB90A slot screw, whose shallow recess leaves its head proud.
for (const suffix of ['', '/M']) {
  const p = suffix ? 12.5 : 12.7;
  const base = suffix ? 'M6' : '1/4-20';
  const type = suffix ? 'M4' : '8-32';
  const name = 'Right-angle bracket';
  supports['AB90A' + suffix] = {
    kind: 'base',
    name,
    slot: true,
    origin: [0, -25.4, -5],
    sockets: [-p, p].map((x) => ({ x, y: 8.89, z: 9.445 + p, type: base, label: x + ' mm' })),
  };
  supports['AB90AV' + suffix] = supports['AB90A' + suffix];
  for (const code of ['AB90B', 'AB90F', 'AB90C', 'AB90CV']) {
    const onZ = code.startsWith('AB90C');
    supports[code + suffix] = {
      kind: 'adapter',
      name,
      base,
      origin: onZ ? [0, 4.445 - p, -25.4] : [0, -25.4, 4.445 - p],
      rotateX: onZ ? -90 : 0,
      sockets: [{ x: 0, y: 8.89, z: onZ ? -2 * p : 2 * p, type: base, label: 'Outer tap' }],
    };
  }
  supports['AB90E' + suffix] = {
    kind: 'adapter',
    name,
    clearance: true,
    origin: [0, 4.445, -25.4],
    rotateX: -90,
    sockets: [-p, p].map((x) => ({
      x,
      y: 8.89,
      z: suffix ? -12.4968 : -12.7,
      type,
      label: x + ' mm',
    })),
  };

  const miniThread = suffix ? 'M3' : '4-40';
  for (const [code, row] of [
    ['MAB90A', suffix ? 10 : 10.16],
    ['MAB90L', p / 2],
    ['MAB90C', 0],
  ]) {
    supports[code + suffix] = {
      kind: 'adapter',
      name: 'Mini right-angle bracket',
      base: miniThread,
      origin: [9.9822, 0, -row],
      sockets: (row ? [0, 2 * row] : [0]).map((z) => ({
        x: suffix ? 10 : 10.16,
        y: 4.064,
        z,
        type: miniThread,
        label: z + ' mm',
      })),
    };
  }

  const step = suffix ? 12.4968 : 12.7;
  const rows = suffix ? [-22.4282, -9.9314] : [22.225, 9.525];
  supports['AP90RL' + suffix] = {
    kind: 'adapter',
    name: 'Large rotational angle bracket',
    base,
    origin: suffix ? [-20.55198, -97.57807, 8.68895] : [2.84309, -82.52214, 2.42172],
    sockets: [-4, -3, -2, -1, 1, 2, 3, 4].map((i) => ({
      x: i * step,
      y: 177.8,
      z: rows[Math.abs(i % 2)],
      type: base,
      label: Number((i * step).toFixed(4)) + ' mm',
    })),
  };

  // The closed FP90 upper plate is shifted 0.01905 mm along -Z from
  // the lower plate. The center of its grid is 3.175 mm behind the screw.
  const points = [[0, 0]];
  for (const sign of [-1, 1]) {
    for (const x of [-p, 0, p]) points.push([x, sign * p]);
    for (const x of [-p / 2, p / 2]) points.push([x, (sign * p) / 2]);
  }
  supports['FP90' + suffix] = {
    kind: 'adapter',
    name: 'Flip platform',
    clearance: true,
    origin: [19.05, 0, -15.875],
    sockets: points.map(([x, z]) => ({
      x: x - 3.175,
      y: 22.225,
      z: z - 0.01905,
      type,
      label: [x, z].join(', ') + ' mm',
    })),
  };
}

// The two halves have opposing counterbores. Both cap heads sit inside
// the assembly, leaving the outside faces available for mounting.
for (const [code, origin, length] of [
  ['KB1X1', [9.27549, 10.11751, 19.66606], 12.67254],
  ['KB25/M', [-3.84229, -17.39308, 11.77335], 12.65884],
]) {
  supports[code] = {
    kind: 'adapter',
    name: 'Kinematic base',
    clearance: true,
    origin,
    sockets: [{ x: 0, y: length, z: 0, label: 'Center', ...counterbore(small) }],
  };
}

for (const [code, origin, y, p, type] of [
  ['KB3X3', [30.77898, 5.41676, -38.31959], 25.41854, 25.4, '1/4-20'],
  ['KB75/M', [-24.51105, 5.81419, -11.8985], 25.01853, 24.9936, 'M6'],
]) {
  const center = code === 'KB3X3' ? -p / 2 : p / 2;
  const points = [[0, -p]];
  for (const x of [-p, p]) points.push([x, -p], [x, 0], [x, p], [x / 4, p]);
  supports[code] = {
    kind: 'base',
    name: 'Kinematic base',
    slot: true,
    origin,
    rotateX: code === 'KB3X3' ? -90 : 0,
    sockets: [
      { x: 0, y, z: center, label: 'Center', ...counterbore() },
      ...points.map(([x, z]) => ({
        x,
        y,
        z: z + center,
        type,
        label: [x, z].join(', ') + ' mm',
      })),
    ],
  };
}

// The fork holds a foot against the table, so the socket is at y=0.
// Put the opening at +Z to keep the short PH20E/M and PH082E knobs
// pointing away from the fork. Datum is the screw axis at the heel plane.
function fork(code, pedestal, origin, z, rotationXYZ = [0, 180, 0], x = 0) {
  const captive = /^CF\d+C/.test(code);
  supports[code] = {
    kind: captive ? 'fork' : 'base',
    name: 'Pedestal clamping fork',
    ...(captive ? { base: code.includes('/M') ? 'M6' : '1/4-20', captive } : { slot: true }),
    origin,
    rotationXYZ,
    sockets: [{ x, y: 0, z, type: 'fork', pedestal, label: pedestal + ' pedestal' }],
  };
}

// A fixed position within the slot for loose screws. The captive versions
// use the screw as supplied, including small offsets from the slot centerline.
fork('CF038-P5', 'CF', [-53.53948, 4.64338, 29.05857], 30);
fork('CF125', 'CF', [0, -6.604, 50], 50);
fork('CF125-P5', 'CF', [-8.31215, -33.81125, 40.0787], 50);
fork('CF175', 'CF', [-39.41458, 3.19478, 5.22832], 50, [90, 180, 0]);
fork('CF038C-P5', 'CF', [12.89372, 5.0397, -0.53886], 35.814);
fork('CF038C/M-P5', 'CF', [12.89372, 5.0397, -0.53886], 35.814);
fork('CF125C', 'CF', [-0.1905, -6.604, 41.72059], 41.72059, undefined, -0.1905);
fork('CF125C/M', 'CF', [0, -6.604, 41.7195], 41.7195);
fork('CF125C/M-P5', 'CF', [-0.3655, -6.604, 41.72353], 41.72353, undefined, -0.3655);
fork('CF175C', 'CF', [-0.1905, -6.604, 10.44024], 49.11704, undefined, -0.1905);
fork('CF175C/M', 'CF', [-0.3655, -6.604, 10.44248], 49.11928, undefined, -0.3655);
fork('PF85B', 'PF', [-84.95089, -8.06467, 62.7912], 50);
fork('PF125B', 'PF', [-57.30534, -1.83933, 38.89361], 50);
fork('PF175B', 'PF', [0, -0.762, 50], 50);
fork('PF175', 'PF', [-4.57904, -36.88645, 24.00808], 50);
fork('MSC2', 'MSC', [0, 0, -13.286], 25, [0, 0, 0]);
fork('SCF1', 'SCF', [0, 15.64, 0], 25, [90, 180, 0]);
for (const code of ['CF175', 'CF125C', 'CF175C', 'CF175C/M', 'PF85B', 'PF125B', 'PF175B'])
  supports[code + '-P5'] = supports[code];

function adapter(code, pedestal, origin, length, top, rotationXYZ) {
  supports[code] = {
    kind: 'adapter',
    name: 'Pedestal base adapter',
    pedestal,
    origin,
    length,
    rotationXYZ,
    sockets: [{ x: 0, y: length, z: 0, label: 'Center', ...top }],
  };
}

adapter('MBE1', 'MSC', [0, 0, 0], 6.35, counterbore(mini));
adapter('BE2', 'CF', [0, -4.2545, 0], 4.699, { ...stud('8-32'), fixed: true });
adapter('BE2/M', 'CF', [-11.97036, -23.41777, 19.33584], 4.699, { ...stud('M4'), fixed: true });
adapter('BE2T', 'CF', [-3.6291, -20.63673, 14.3391], 4.699, { type: '8-32' });
adapter('BE2T/M', 'CF', [0, -2.3495, 0], 4.699, { type: 'M4' });
supports.BE2T.base = '8-32';
supports['BE2T/M'].base = 'M4';
for (const suffix of ['', '/M']) {
  const metric = !!suffix;
  const thread = metric ? 'M6' : '1/4-20';
  const type = metric ? 'M4' : '8-32';
  const be = metric ? [-13.68996, -15.38052, 16.07709] : [-10.51928, -8.15323, 9.49385];
  const pb = metric ? [16.57901, 18.71917, 36.20423] : [17.21913, 19.07814, 35.62257];
  // Studs project into the next part. Use the shoulder for the stack height.
  adapter('BE1' + suffix, 'CF', [0, -4.699, 0], 4.699, stud(thread));
  supports['BE1' + suffix + '-P5'] = supports['BE1' + suffix];
  adapter('BE1R' + suffix, 'CF', [0, -0.254, 0], 4.699, stud(thread));
  adapter('BE1T' + suffix, 'CF', be, 4.699, { type: thread });
  supports['BE1T' + suffix].base = thread;
  adapter('PB4' + suffix, 'PF', pb, 6.096, stud(thread));
  adapter(
    'PB4R' + suffix,
    'PF',
    [metric ? 0 : -17.99812, 0, -6.096],
    6.096,
    stud(thread),
    [-90, 0, 0],
  );
  adapter('SBE1' + suffix, 'SCF', [0, 0, 0], metric ? 12.5 : 12.7, { type });
  supports['SBE1' + suffix].base = type;
  adapter('SBE2' + suffix, 'SCF', [0, 0, 0], metric ? 25 : 25.4, { type });
  supports['SBE2' + suffix].base = thread;
  const length = metric ? 12.5 : 12.7;
  adapter('RS05PC' + suffix, 'CF', [0, -length / 2, 0], length, counterbore());
  supports['RS05PC' + suffix].name = 'Ceramic pedestal post';
}

// The AI reducers have a tapped socket at each end, large end on +Y
// in the STEP. The AS adapters have a fixed stud above the shoulder.
for (const [code, base, thread, bottom, length] of [
  ['AI6M4M', 'M6', 'M4', 6.35, 12.7],
  ['AI6M8E', 'M6', '8-32', 6.35, 12.7],
  ['AI25E4M', '1/4-20', 'M4', 6.35, 12.7],
  ['AI25E8E', '1/4-20', '8-32', 6.35, 12.7],
  ['AS6M25E', 'M6', '1/4-20', -8.001, 9.652],
  ['AS25E6M', '1/4-20', 'M6', -8.001, 9.652],
  ['AS6M4M', 'M6', 'M4', -7.6835, 10.922],
  ['AS6M8E', 'M6', '8-32', -7.6835, 10.922],
  ['AS25E4M', '1/4-20', 'M4', -7.6835, 10.922],
  ['AS25E8E', '1/4-20', '8-32', -7.6835, 10.922],
  ['AS4M6M', 'M4', 'M6', -8.636, 10.922],
  ['AS8E6M', '8-32', 'M6', -8.636, 10.922],
  ['AS4M25E', 'M4', '1/4-20', -8.636, 10.922],
  ['AS8E25E', '8-32', '1/4-20', -8.636, 10.922],
  ['AS4M8E', 'M4', '8-32', -7.112, 9.144],
  ['AS8E4M', '8-32', 'M4', -7.112, 9.144],
]) {
  const tapped = code.startsWith('AI');
  const top = tapped ? { type: thread, label: thread } : { ...stud(thread), fixed: true };
  supports[code] = {
    kind: 'adapter',
    name: 'Thread adapter',
    origin: [0, bottom, 0],
    rotateX: tapped ? 180 : undefined,
    length,
    base,
    sockets: [{ x: 0, y: length, z: 0, ...top }],
  };
}

// These spacers have a through tap. The plain clearance spacers (RS…M
// without a slash) need one screw through the stack and cannot act as taps.
for (const [index, size] of ['016', '020', '024', '028', '031', '035', '039'].entries()) {
  for (const [code, base, length] of [
    ['RS' + (index + 4) + '/M', 'M6', index + 4],
    ['RS' + size, '1/4-20', (size / 100) * 25.4],
  ]) {
    supports[code] = {
      kind: 'riser',
      name: 'Tapped post spacer',
      length,
      base,
      origin: [0, -length / 2, 0],
      sockets: [{ x: 0, y: length, z: 0, type: base, label: 'Center' }],
    };
  }
}

// BA2E and BA2F clamp through the plate. The small threaded hole beside
// the bore is for a rotation stop. RB2 has the same size-specific RS fit.
for (const [code, origin, x, z, length, tr] of [
  ['BA2E', [-23.54052, 17.27779, -16.81789], 25.4, 0, 12.065, true],
  ['BA2E/M', [-24.21354, 3.49438, -6.88072], 25, 0, 12.065, true],
  ['BA2F', [-19.23175, 1.72395, -8.52452], 25.4, 0, 12.065],
  ['BA2F/M', [-18.83175, 1.72395, -8.52452], 25, 0, 12.065],
  ['RB2', [0, 10.071, 0], 0, -50, 22.86],
  ['RB2/M', [0, 0, -10.071], 0, -50, 22.86],
]) {
  const metric = code.endsWith('/M');
  const diameter = tr ? 12.7 : metric ? 25 : 25.4;
  supports[code] = {
    kind: 'holder',
    name: 'Clamping post base',
    slot: true,
    origin,
    rotateX: code === 'RB2' ? -90 : undefined,
    length,
    depth: length,
    sockets: [
      {
        x,
        y: length,
        z,
        type: tr ? 'clamp' : 'rsClamp',
        minimum: 10,
        diameter,
        label: 'Ø' + diameter + ' mm clamp',
      },
    ],
  };
}

for (const suffix of ['', '/M']) {
  const length = suffix ? 38 : 38.1;
  supports['RSHF15' + suffix] = {
    kind: 'holder',
    name: 'Forkless pillar post holder',
    origin: [0, 0, 0],
    base: suffix ? 'M6' : '1/4-20',
    captive: true,
    length,
    // Stop at the top of the captive thumbscrew in the supplied assembly.
    depth: length - 14.859,
    sockets: [
      {
        x: 0,
        y: length,
        z: 0,
        type: 'rsClamp',
        minimum: length - 25.781,
        label: 'RS flexure clamp',
      },
    ],
  };
  for (const [size, mm, inches] of [
    ['05', 12.4968, 12.7],
    [1, 24.9936, 25.4],
    [1.5, 37.9984, 38.1],
    [2, 50.0126, 50.8],
  ]) {
    const length = suffix ? mm : inches;
    const base = suffix ? 'M3' : '4-40';
    supports['MSP' + size + suffix] = {
      kind: 'riser',
      name: 'Mini pedestal pillar post',
      origin: [0, 0, 0],
      pedestal: 'MSC',
      length,
      base,
      sockets: [{ x: 0, y: length, z: 0, ...stud(base) }],
    };
  }
}

function miniHolder(code, length, depth, minimum, origin = [0, 0, 0]) {
  const profile = {
    kind: 'holder',
    name: 'Mini post holder',
    length,
    depth,
    origin,
    sockets: [{ x: 0, y: length, z: 0, type: 'miniClamp', minimum, depth, label: 'Ø6 mm clamp' }],
  };
  supports[code] = profile;
  return profile;
}

// The bare pedestal holders are through bored. MPH75 has a higher
// flexure in the supplied model than the nominal drawing height.
for (const [size, length] of [
  [25, 24.99465],
  [50, 49.99465],
  [75, 76.40665],
]) {
  miniHolder('MPH' + size, length, length, 5).pedestal = 'MSC';
}
// The section views give maximum insertion and adjustment travel.
// Minimum engagement is the difference between those dimensions.
for (const [size, length, depth, minimum] of [
  ['075T', 19.05, 12.7, 6.35],
  ['1T', 25.4, 19.05, 6.35],
  ['15T', 38.1, 19.05, 6.35],
  ['2T', 50.8, 19.05, 6.35],
  ['3T', 76.2, 19.05, 6.35],
  ['19T/M', 19, 13, 6.6],
  ['25T/M', 25, 19, 6],
  ['38T/M', 38, 19, 6],
  ['50T/M', 50, 19, 6],
  ['75T/M', 75, 19, 6],
]) {
  miniHolder('MPH' + size, length, depth, minimum).base = size.endsWith('/M') ? 'M3' : '4-40';
}
// MSL uses a swivel base with an M6 or 1/4" slot and an open center.
for (const [size, length] of [
  ['075', 19.1262],
  [1, 25.4],
  [1.5, 38.1],
  [2, 50.8762],
  [3, 76.2],
]) {
  const alongX = size === 2;
  const origin = alongX ? [25, -6.4262, 0] : [0, -0.0762, 25];
  const part = miniHolder('MSL' + size, length, length, 6.35, origin);
  part.slot = true;
  if (alongX) part.sockets[0].x = -25;
  else part.sockets[0].z = -25;
}

// ER90B uses end taps along STEP Z. The two Y screws lock the rod.
for (const [code, origin, length, base, rotateX] of [
  ['NX1F', [-59.91921, -39.07248, 54.32177], 18.91094, '8-32'],
  ['NX1F/M', [2.88931, -10.10795, 1.50299], 18.91094, 'M4'],
  ['NX1NF', [0, -18.89474, 0], 18.89474, '8-32'],
  ['NX1NF/M', [0, -18.89474, 0], 18.89474, 'M4'],
  ['SC1', [-25.30024, -10.12084, 15.04963], 15.24, '8-32'],
  ['SC1/M', [-52.86913, 40.98335, -5.12208], 15.24, 'M4'],
  ['ER90B', [0, 0, 0], 12.7, '4-40', -90],
  ['ER90B/M', [0, 0, 0], 12.7, 'M3', -90],
  ['ER90BA', [1.1097, -2.4585, -3.22816], 12.7, '4-40'],
]) {
  supports[code] = {
    kind: 'adapter',
    name: code.startsWith('NX')
      ? 'Indexing base'
      : code.startsWith('SC')
        ? 'Rail spacer'
        : 'Rod bracket',
    origin,
    rotateX,
    length,
    base,
    sockets: [{ x: 0, y: length, z: 0, type: base, label: 'Opposite tap' }],
  };
}

for (const [code, origin, y] of [
  ['KB2X2', [-69.21619, 27.28024, 7.91425], 25.4186],
  ['KB50/M', [39.53035, 29.07069, 16.27833], 25.0122],
]) {
  const metric = code.endsWith('/M');
  const z = metric ? 0.0064 : 0;
  const sockets = [{ x: 0, y, z, ...counterbore(), label: 'Center' }];
  for (const [p, type] of metric
    ? [
        [12.5, 'M6'],
        [6.2484, 'M4'],
      ]
    : [
        [12.7, '1/4-20'],
        [6.35, '8-32'],
      ])
    for (const x of [-p, p])
      for (const dz of [-p, p])
        sockets.push({ x, y, z: z + dz, type, label: [x, dz].join(', ') + ' mm' });
  supports[code] = {
    kind: 'base',
    name: 'Kinematic base',
    slot: true,
    origin,
    rotateX: -90,
    sockets,
  };
}

for (const [code, origin] of [
  ['CL2', [-9.64051, -4.2207, -0.95671]],
  ['CL2/M', [-10.18719, -8.1272, 1.98578]],
  ['CL2V-P5', [-6.75, -15.748, 0]],
  ['CL2V/M-P5', [-6.75, -15.748, 0]],
]) {
  supports[code] = {
    kind: 'base',
    name: 'Variable height clamp',
    slot: true,
    origin,
    sockets: [
      {
        x: -25,
        y: 15.748,
        z: 0,
        type: code.includes('/M') ? 'M6' : '1/4-20',
        label: 'Through tap',
      },
    ],
  };
}
supports['CL2-P5'] = supports.CL2;
supports['CL2/M-P5'] = supports['CL2/M'];

supports['MA4/M'] = {
  kind: 'base',
  name: 'Post adapter plate',
  slot: true,
  origin: [0, 55.88, 0],
  sockets: [0, -12.7, 12.7].map((z) => ({
    x: -17.018,
    y: 12.446,
    z,
    type: 'M4',
    label: z + ' mm',
  })),
};

for (const [code, origin, length, base] of [
  ['APM07', [8.26022, 13.99246, 32.4602], 10.541, '1/4-20'],
  ['APM07/M', [9.83242, 14.30346, 31.52483], 10.541, 'M6'],
  ['PMTR', [37.14889, 29.16337, 49.58814], 10.414, '1/4-20'],
  ['PMTR/M', [17.38473, 20.44006, 64.9287], 10.414, 'M6'],
  ['UBP1', [-12.7, 0, 0], 9.525, '8-32'],
  ['UBP1/M', [-12.5, 0, 0], 9.525, 'M4'],
]) {
  const pitch = code.endsWith('/M') ? 25 : 25.4;
  supports[code] = {
    kind: 'adapter',
    name: 'Through-tapped support',
    base,
    origin,
    sockets: [{ x: pitch, y: length, z: 0, type: base, label: 'Outer tap' }],
  };
}

// The two diagonals of the universal plates are counterbored from
// opposite faces. Only the top recesses take table screws.
for (const [code, origin, rotateX, y, n] of [
  ['C1520', [-12.80603, 13.18888, -7.06347], -90, 8.89, 2],
  ['C1520/M', [-40.4414, 4.01224, 13.75382], -90, 8.89, 2],
  ['MB4A', [0, 0, -12.192], -90, 12.192, 3],
  ['MB1111A/M', [56.25, 0, -56.25], 0, 12.7, 3],
  ['UBP2', [-24.49183, 9.81054, 1.49637], -90, 9.525, 2],
  ['UBP2/M', [-10.73078, 11.3708, -7.06267], -90, 10, 2],
  ['UBP3', [0, -9.525, 0], 0, 9.525, 3],
  ['UBP3/M', [0, 0, 0], 0, 10, 3],
]) {
  const metric = code.endsWith('/M');
  const thread = metric ? 'M6' : '1/4-20';
  const p = metric ? 12.5 : 12.7;
  const d = n * p;
  const cross = code.startsWith('C');
  const universal = code.startsWith('UBP');
  const offsets = [];
  for (const x of [-d, d]) {
    if (cross) offsets.push([x, 0], [0, x]);
    else if (universal) offsets.push([x, n === 2 ? x : -x]);
    else offsets.push([x, -d], [x, d]);
  }
  const sockets = [];
  function add(x, z) {
    sockets.push({ x, y, z, type: thread, label: [x, z].join(', ') + ' mm' });
  }
  if (!universal) {
    add(0, 0);
    for (const x of [-p, p]) {
      add(x, 0);
      add(0, x);
    }
  } else {
    for (const x of [-p / 2, p / 2])
      for (const z of [-1.5 * p, 1.5 * p]) {
        if (n === 2) add(z, x);
        else add(x, z);
      }
  }
  supports[code] = {
    kind: 'adapter',
    name: 'Mounting plate',
    origin,
    rotateX,
    pattern: { thread, offsets, label: offsets.length + ' × ' + thread + ' counterbores' },
    sockets,
  };
}

for (const suffix of ['', '/M']) {
  const metric = !!suffix;
  const thread = metric ? 'M6' : '1/4-20';
  const pitch = metric ? 25 : 25.4;
  const p = metric ? 12.4968 : 12.7;
  const y = metric ? 109.9998 : 111.125;
  const sockets = [];
  for (const x of [0, -p, p])
    for (const z of [0, -p, p])
      sockets.push({ x, y, z, type: thread, label: [x, z].join(', ') + ' mm' });
  for (const i of [-3, -1, 1, 3])
    for (const z of [-p / 2, p / 2]) {
      const x = (i * p) / 2 + (metric ? 0.0254 : 0);
      sockets.push({ x, y, z, type: metric ? 'M4' : '8-32', label: [x, z].join(', ') + ' mm' });
    }
  supports['TS240' + suffix] = {
    kind: 'adapter',
    name: 'Tombstone block',
    origin: metric ? [0, -10, 0] : [-16.66217, -44.26055, -2.12155],
    pattern: {
      thread,
      offsets: [
        [0, -pitch],
        [0, pitch],
      ],
      label: 'Two BA2 slots',
    },
    sockets,
  };
  for (const [code, height] of [
    ['VB01A', 152.4],
    ['VB01', 298.45],
    ['VB01B', 457.2],
  ]) {
    supports[code + suffix] = {
      kind: 'adapter',
      name: 'Vertical breadboard bracket',
      origin: [-149.225, -3 * pitch, 0],
      rotationXYZ: [0, 0, 90],
      pattern: {
        thread,
        offsets: [
          [-pitch, 0],
          [0, 0],
          [pitch, 0],
        ],
        label: 'Three foot holes',
      },
      sockets: [{ x: p - 3 * pitch, y: height, z: 0, type: thread, label: 'Top tap' }],
    };
  }
}

for (const [code, origin] of [
  ['KBM1', [-9.26421, 8.31687, 21.75788]],
  ['KBM1/M', [-22.06203, 3.3186, 30.32936]],
]) {
  const metric = code.endsWith('/M');
  const p = metric ? 12.5 : 12.7;
  const sockets = [];
  for (const i of [0, -1, 1, -2, 2, -3, 3]) {
    for (const j of [0, -1, 1, -2, 2, -3, 3]) {
      if (Math.abs(i) === 2 && Math.abs(j) < 3) continue;
      const x = i * p,
        z = j * p;
      sockets.push({
        x,
        y: 24.71044,
        z,
        type: metric ? 'M6' : '1/4-20',
        label: [x, z].join(', ') + ' mm',
      });
    }
  }
  supports[code] = {
    kind: 'adapter',
    name: 'Switchable kinematic breadboard',
    origin,
    rotateX: 90,
    pattern: { thread: 'M6', spacing: 50, clearance: 7 },
    sockets,
  };
}

// undefined delegates to the ordinary thread and clamp rules.
// null rejects a recognized interface without trying a second joint.
export function supportJoint(socket, code, part) {
  if (socket.type === 'fork')
    return socket.pedestal === part.pedestal
      ? { depth: 0, screw: 'Pedestal clamping fork' }
      : null;
  if (socket.type === 'counterbore')
    return !part.captive && socket.threads.includes(part.base)
      ? { depth: 0, screw: part.base + ' cap screw from below' }
      : null;
  if (socket.type === 'miniClamp') {
    if (!part.miniPost) return null;
    const depth = Math.min(socket.depth, part.length - 3);
    return depth >= socket.minimum ? { depth, screw: 'Mini post clamp' } : null;
  }
  if (socket.type === 'rsClamp' && socket.diameter && part.shaft === 'RS') {
    const diameter = code.endsWith('/M') ? 25 : 25.4;
    if (diameter !== socket.diameter) return null;
  }
  if (socket.fixed && part.clearance) return null;
  if (part.captive)
    return socket.type === part.base
      ? { depth: 0, screw: 'Captive ' + part.base + ' screw' }
      : null;
}
