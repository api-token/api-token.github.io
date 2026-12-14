export const fixedMounts = {};

for (const suffix of ['', '/M']) {
  const thread = suffix ? 'M6' : '1/4-20';
  const pitch = suffix ? 25 : 25.4;
  const narrow = suffix ? 19 : 19.05;

  fixedMounts['FMB1' + suffix] = {
    kind: 'adapter',
    name: 'Fixed mount rotation baseplate',
    origin: [0, 0, 0],
    pattern: {
      thread,
      offsets: [
        [0, 0],
        [pitch, -pitch],
      ],
      label: 'Pivot and arc slot',
    },
    sockets: [
      [narrow, -14.224],
      [pitch, -20.574],
    ].flatMap(([spacing, z]) =>
      [-1, 1].map((side) => ({
        x: (side * spacing) / 2,
        y: 9.525,
        z,
        type: thread,
        label: spacing + ' mm · ' + (side < 0 ? 'left' : 'right'),
      })),
    ),
  };

  for (const [code, spacing, centerX, y, z] of [
    ['FCPM16', narrow, 0, -26.67, -3.6195],
    ['FCPM30', narrow, 0, 0, 12.827],
    ['FDM12', narrow, 0, 0, 3.6195],
    ['FDM20', narrow, 0, 0, 3.6195],
    ['FDM25', pitch, 0, 0, 12.827],
    ['FDM36', pitch, 0, 0, 12.827],
    ['FLM05', narrow, 15.875, 0, -13.462],
    ['FLM05T', narrow, 15.875, 0, -17.018],
    ['FLM1', narrow, 19.05, 0, -17.399],
    ['FLM1T', narrow, 19.05, 0, -22.352],
    ['FLM2', pitch, 31.75, 0, -20.193],
    ['FLM2T', pitch, 31.75, 0, -24.13],
    ['FLTM1', narrow, 0, -26.67, -5.08],
    ['FMM05F', narrow, 0, -19.05, -3.6195],
    ['FMM05R', narrow, 15.875, 0, -15.494],
    ['FMM1F', narrow, 0, -26.67, -3.6195],
    ['FMM1R', narrow, 19.05, 0, -15.494],
    ['FMM15F', pitch, 0, 0, -12.827],
    ['FMM15R', pitch, 25.4, 0, -22.098],
    ['FMM2F', pitch, 0, 0, -12.827],
    ['FMM2R', pitch, 31.75, 0, -22.098],
    ['FMMP1', narrow, 0, 0, -14.224],
    ['FPM1', narrow, 0, 0, -14.224],
    ['FRM05', narrow, 0, -19.05, -3.6195],
    ['FRM1', narrow, 0, -26.67, -2.04408],
    ['KVM2', pitch, 0, 0, 0.1905],
  ]) {
    fixedMounts[code + suffix] = {
      kind: 'mount',
      name: 'OEM fixed mount',
      origin: [centerX - spacing / 2, y, z],
      rotationXYZ: [0, 0, 0],
      pattern: {
        thread,
        offsets: [
          [0, 0],
          [spacing, 0],
        ],
        label: '2 holes · ' + spacing + ' mm apart',
      },
      sockets: [],
    };
  }
}

for (const suffix of ['', '/M']) {
  const thread = suffix ? 'M6' : '1/4-20';
  const p = suffix ? 25 : 25.4;
  fixedMounts['PHYS12P' + suffix] = {
    kind: 'riser',
    name: 'Adjustable support column',
    origin: [0, 0, 0],
    pattern: {
      thread,
      offsets: [
        [-p, 0],
        [p, 0],
        [0, -p],
        [0, p],
      ],
      label: 'Four flange holes',
    },
    sockets: [{ x: 0, y: 254, z: 0, type: thread, label: 'Center' }],
  };
}

for (const [code, origin, left, right, tapX] of [
  ['MT-FN1', [-198.26869, -532.59605, 1542.17155], -200, 225, -32.13712],
  ['MTM-FN1', [-144.48874, -533.7179, 1537.24405], -225, 200, -64.17252],
  ['MTME-FN1', [-144.48874, -533.7179, 1537.24405], -225, 200, -64.17252],
]) {
  fixedMounts[code] = {
    kind: 'stage',
    name: 'Microscope translator',
    origin,
    pattern: {
      thread: 'M6',
      offsets: [
        [0, -37.5],
        [0, 37.5],
        [left, -12.5],
        [left, 12.5],
        [right, -12.5],
        [right, 12.5],
      ],
      label: 'Six M6 counterbores',
    },
    sockets: [tapX, tapX + 226.8].flatMap((x) =>
      [-75.7, 75.7].map((z) => ({
        x,
        y: 93.75,
        z,
        type: 'M6',
        label: [+x.toFixed(2), -z].join(', ') + ' mm',
      })),
    ),
  };
}

for (const [codes, base, origin, rotateX] of [
  ['FB-38', 'M6', [-13.82787, 5.8793, 0.61395], -90],
  ['FB-38W FB-51W', 'M6', [3.81, 0, 0]],
  ['FB-51', 'M6', [0, -9.398, -3.81]],
  ['FB-76W FT-38X100 FT-38X135 FT-38X165 FT-38X229', 'M6', [5.08, -4.699, 0]],
  ['FT-51X60', '1/4-20', [71.23905, 4.15473, -14.8407]],
  ['FT-51X76', 'M6', [3.81, -15.621, 5.08]],
  ['VCFL35', '1/4-20', [0, 0, 0]],
  ['VCFL35/M', 'M6', [0, 0, 0]],
  ['HCP', 'M4', [0, 0.127, -8.89]],
  ['CDFW5/M', 'M4', [-31.1214, -20.32, -18.8786]],
  ['CTV12', '8-32', [0, 6.8, 28], 90],
  ['S712', '1/4-20', [0, -3.175, 50.8]],
  ['S712/M', 'M6', [0, -3.175, 50.8]],
]) {
  for (const code of codes.split(' '))
    fixedMounts[code] = {
      kind: 'mount',
      name: code,
      base,
      origin,
      rotateX,
      sockets: [],
    };
}

for (const [codes, origin, rotateX, thread, positions] of [
  [
    'FFBM-S-1310-Y FFBM-S-1310-Y-PC FFBM-S-1550-Y FFBM-S-1550-Y-PC',
    [-19.02456, 31.75, -50.546],
    -90,
    'M6',
    [-25, 25],
  ],
  ['TC4', [0, 0, -59.69], 0, 'M6', [-12.5, 12.5]],
  [
    'RLAFC1F RLAFC1S',
    [0, -5.08, 0],
    0,
    '1/4-20',
    [-127, -101.6, -76.2, -50.8, -25.4, 0, 25.4, 50.8, 76.2, 101.6, 127],
  ],
]) {
  for (const code of codes.split(' '))
    fixedMounts[code] = {
      kind: 'mount',
      name: code,
      origin,
      rotationXYZ: [rotateX, positions.length > 2 ? 90 : 0, 0],
      pattern: {
        thread,
        offsets: positions.map((x) => [x, 0]),
        label: positions.length > 2 ? 'RLA1200 counterbores and slots' : 'Two counterbored slots',
      },
      sockets: [],
    };
}

for (const [code, origin, rotationXYZ] of [
  ['APM05', [-16.35905, 11.67219, 40.18732], [0, 0, 90]],
  ['APM05/M', [4.59012, 21.34368, 31.80307], [0, 0, 90]],
  ['KBB2X2', [0, 0, -12.319], [-90, 0, 0]],
  ['KBB50/M', [0, 0, -12.319], [-90, 0, 0]],
  ['SB1B', [-5.85289, -6.95402, 4.6298]],
]) {
  fixedMounts[code] = { kind: 'base', name: code, slot: true, origin, rotationXYZ, sockets: [] };
}

for (const [code, base, origin] of [
  ['PCMP', '1/4-20', [6.2103, -3.81, 0]],
  ['PCMV', '1/4-20', [6.2103, -5.715, 0]],
  ['MPM05/M', 'M3', [0, -17.5895, 0]],
]) {
  fixedMounts[code] = { kind: 'adapter', name: code, base, captive: true, origin, sockets: [] };
}

// The KBS98 exports include a reference MB6 or MB12 as their first solid.
// Keep the three seats at their supplied spacing on the user's own board.
for (const [code, origin, first, rest, turn] of [
  ['KBS98', [0, 6.35, 0], 139.7, 7.493, 90],
  ['KBS98B', [-34.50317, 41.46328, -5.64859], 63.5, 11.049, 0],
  ['KBS98T', [0, -6.35, 0], 139.7, 0, 0],
]) {
  const inner = +(first - 25.4).toFixed(1);
  const offsets = [-1, 1].flatMap((side) => [
    [side * 12.7, first],
    [side * first, -inner],
    [side * inner, -first],
  ]);
  fixedMounts[code] = {
    name: 'Kinematic breadboard seats',
    kind: 'adapter',
    referenceBoard: true,
    origin,
    rotateX: code === 'KBS98T' ? 180 : 0,
    rest,
    pattern: {
      thread: '1/4-20',
      offsets: turn ? offsets.map(([x, z]) => [z, -x]) : offsets,
      label: code === 'KBS98T' ? '6 × ¼-20 · top seats inverted' : '6 × ¼-20 · three seats',
    },
    sockets: [],
  };
}

// Vertical assemblies can be fastened at the foot. Their sideways output
// faces cannot serve as upward taps in the bench.
function foot(codes, origin, joint, rotationXYZ = [0, 0, 0]) {
  for (const code of codes.split(' ')) {
    fixedMounts[code] = { kind: 'adapter', name: code, origin, rotationXYZ, ...joint, sockets: [] };
  }
}

const across = (xs, zs) => xs.flatMap((x) => zs.map((z) => [x, z]));
const both = (r) => [-r, r];
const bolts = (thread, offsets) => ({
  pattern: { thread, offsets, label: offsets.length + ' × ' + thread },
});
for (const [codes, origin, wide, deep] of [
  ['DTSA03 DTSA03V', [27.65, 0, 0], 1, 2],
  ['DTSA03/M DTSA03V/M', [27.65, 0, 0], 1, 2],
  ['LX20XZ', [0, -10.16, 0], 2, 2],
  ['LX20XZ/M', [0, -10.16, 0], 2, 2],
  // LX20YZ/M retains the 50.8 mm square of the inch model.
  ['LX20YZ LX20YZ/M LX30', [17.86588, -9.30698, -2.7581], 2, 2],
  ['LX30/M', [17.86588, -9.30698, -2.7581], 2, 2],
  ['M30A2', [47.9, 0, 0], 2, 4],
  ['M30A2/M', [47.5, 0, 0], 2, 4],
  ['LT3', [-73.025, 0, 73.025], 5, 2],
  ['LT3/M', [0, 0, -47.625], 5, 2],
  ['MT3 MT3A MT3-Z8 MT3-Z9', [-53.975, 0, 30.48], 4, 1],
  ['MT3/M MT3/M-Z8 MT3/M-Z9', [-53.975, 0, 30.48], 4, 1],
  ['MT3-Z6', [0.8002, -14.46324, 70.8344], 1, 4],
  ['PT3 PT3A PT3-Z7', [0, -4.572, 0], 2, 4],
  ['PT3/M', [-0.0066, -4.572, -0.004], 2, 4],
  ['PT3A/M', [0, -4.572, 0], 2, 4],
  ['PT3-Z8 PT3-Z9', [227.6218, 56.10816, 261.991], 2, 4],
  ['PT3/M-Z8 PT3/M-Z9', [7.3208, -14.25187, 2.7133], 2, 4],
  ['XR25P-K2/M', [0, -7.11203, 0], 2, 4],
  ['XRN25P-K2', [0, -7.112, 0], 3, 1],
  ['XRN25P-K2/M', [0, -7.112, 0], 3, 1],
  ['MTS50XYZ/M', [-0.15645, -10.81112, 4.03055], 7, 1],
]) {
  const metric = codes.includes('/M') && !codes.startsWith('LX20YZ');
  const half = (intervals) => both((intervals * (metric ? 125 : 127)) / 10);
  foot(codes, origin, bolts(metric ? 'M6' : '1/4-20', across(half(wide), half(deep))));
}
foot(
  'LTSP2/M LTSP3/M',
  [-62.5285, -127.97345, -44.77],
  bolts('M6', across(both(37.5), [-37.5, -12.5, 12.5, 37.5])),
);
foot(
  'NRT150P1',
  [-12.5285, -127.97345, -40.5],
  bolts('1/4-20', across(both(25.4), [-25.4, 0, 25.4])),
);
foot('MC1000A', [3.8511, -2.46131, -4.24268], bolts('1/4-20', across(both(25.4), [0])));
foot('PD1Z', [12.5, 4.57686, 0], bolts('8-32', across([0], both(12.7))));
foot('DT12XYZ-RA/M', [-44.02781, -12.15874, -65.15089], { base: 'M4' }, [90, 0, 0]);
foot('NF3D2P50', [69.09078, -13.51523, 23.10365], { base: 'M6' }, [0, 0, -90]);
foot(
  'LNR50P2/M',
  [61.13465, 48.58486, 75.98408],
  {
    ...bolts('M6', across([-25, 0, 25], both(25))),
    pinSpacing: 63.5,
    rest: 4.8,
  },
  [0, 90, 0],
);
for (const [codes, thread, halfWidth, halfDepth] of [
  ['MTS25XYZ/M MTS25XYZ/M~2', 'M6', 75, 12.5],
  ['MTS25XYZ~2', '1/4-20', 76.2, 12.7],
])
  foot(codes, [-15.97891, 0, -21.5], {
    ...bolts(thread, across(both(halfWidth), both(halfDepth))),
    relief: [-51.24807, -5.24483, 1.5],
    rest: 2.081,
  });
foot('NRT150P1/M', [-0.69101, 1.22899, 1.5], bolts('M6', across(both(25), [-25, 0, 25])));
foot('PT102', [-8.71799, -28.78187, 1.62057], bolts('1/4-20', across([0], both(25.4))));
foot('PT102/M', [5.0292, -39.624, 0], bolts('M6', across([0], both(25))));
foot('MS3', [0, -4.445, 0], bolts('1/4-20', across(both(25.4), [0])));
foot('MS3/M', [0, -4.445, 0], bolts('M6', across(both(25), [0])));
foot('LNR25P1', [45.25, 0, -32.65], bolts('1/4-20', across(both(38.1), [0])));
foot('MSRP01', [0, 0, 22.606], { base: '4-40' }, [90, 0, 0]);
foot('MSRP01/M', [0, 0, 22.606], { base: 'M3' }, [90, 0, 0]);
for (const [codes, origin, tilt] of [
  ['DT12XYZ', [143.28953, -12.7, -6], -90],
  ['DT12XYZ/M', [-15.22274, 18.85207, 25.5967], 90],
  ['DT12XZ', [61.77354, 12.7, -6], -90],
  ['DT12XZ/M', [-63.11355, -8.78965, -19.36963], 90],
  ['DT12XZV DT12XYZV', [0, 0, 0], 0],
  ['DT12XZV/M DT12XYZV/M', [0, 0, 0], 0],
])
  foot(codes, origin, { base: codes.includes('/M') ? 'M6' : '1/4-20', captive: true }, [
    tilt,
    0,
    0,
  ]);

// Both PR01 rotors have a 30 mm square of 4-40 taps around an open center.
for (const suffix of ['', '/M']) {
  const large = suffix ? 'M6' : '1/4-20';
  const edge = suffix ? 25 : 25.4;
  const taps = (points, type) =>
    points.map(([x, z]) => ({
      x: x + 15,
      y: 7.62,
      z: z + 15,
      type,
      label: x || z ? [x, -z].join(', ') + ' mm' : 'Center',
    }));
  const outer = taps(across(both(edge), both(12.7)), large);
  const joint = bolts('4-40', across([0, 30], [0, 30]));
  fixedMounts['PR01A' + suffix] = {
    kind: 'adapter',
    name: 'PR01 adapter plate',
    origin: suffix ? [-13.24976, -3.13524, -16.382] : [-18.7124, -4.58116, -12.5171],
    ...joint,
    sockets: [
      ...taps([[0, 0]], large),
      ...outer,
      ...taps(across(both(3.683), both(16.51)), suffix ? 'M4' : '8-32'),
      ...taps(across(both(5.6515), [0]), '4-40'),
      ...(suffix
        ? taps([...across(both(14.6685), both(25.4)), ...across(both(29.337), [0])], 'M4')
        : []),
    ],
  };
  fixedMounts['CRA30' + suffix] = {
    kind: 'adapter',
    name: 'Cage rotation adapter',
    origin: [-15, -3.81, -15],
    ...joint,
    sockets: outer,
  };
}

// The ELL21 annulus has no center tap. Clock the 44 mm square to its
// supplied orientation and measure both the screws and taps from one corner.
const rotate30 = ([x, z]) => [(x * Math.sqrt(3)) / 2 + z / 2, (z * Math.sqrt(3)) / 2 - x / 2];
const ellBolts = across([0, -44], [0, -44]).map(rotate30);
for (const suffix of ['', '/M']) {
  const p = suffix ? 25 : 25.4;
  for (const model of ['ELLA6', 'ELLA7']) {
    const solid = model === 'ELLA6';
    const points = [
      ...across(both(p / 2), solid ? [-p, -p / 2, 0, p / 2, p] : [-p, -p / 2, p / 2, p]),
      ...across(both(p), both(p / 2)),
      ...(solid ? [[0, 0]] : []),
    ];
    fixedMounts[model + suffix] = {
      kind: 'adapter',
      name: 'Rotation stage adapter',
      origin: [22, 0, 22],
      rotationXYZ: [0, 30, 0],
      ...bolts('M3', ellBolts),
      sockets: points.map(([u, v]) => {
        const [x, z] = rotate30([u - 22, v - 22]);
        return { x, y: 6, z, type: suffix ? 'M6' : '1/4-20', label: [u, -v].join(', ') + ' mm' };
      }),
    };
  }
}

foot('ELLA3', [-0.00225, -9.25, -20.98471], { clearance: true, postOnly: true }, [-90, 0, 0]);
foot(
  'LNR25P2',
  [-35, 0, 0],
  bolts('1/4-20', [
    [-12.7, 0],
    [12.7, 0],
    [0, -12.7],
    [0, 12.7],
  ]),
);
foot(
  'NR360SP2 NR360SP2/M',
  [40, 0, -50],
  bolts('M6', [[0, 0], [-25, 0], [25, 0], ...across(both(12.5), both(25))]),
);
for (const [code, first, span] of [
  ['MTS25A-Z8', -143.75, 150],
  ['MTS50A-Z8', -177.25, 175],
  ['MTS100A-Z8', -252.25, 250],
])
  foot(code, [first, 0, -21.5], bolts('M6', across([0, span], both(12.5))));
for (const [code, origin] of [
  ['NF5A/M', [-13.397345, 0.99553, 40.95363]],
  ['NF5AP20/M', [-4.597705, 1.213995, 36.16176]],
  ['NF5D/M', [1.938, 5.427935, 29.85006]],
  ['NF5DP20/M', [18.612895, -2.051745, 26.13254]],
  ['NF5DP20S/M', [-23.977615, -3.575385, 49.64211]],
])
  foot(code, origin, bolts('M6', across(both(25), [0])), [0, 0, -0.65929]);

foot('DT12A', [-15.6481, -21.72858, 1.65699], { clearance: true }, [0, 0, 90]);
foot(
  'DT12A-RA DT12A-RA/M DT12A-RA~2 DT12RA',
  [-25.47425, 45.54642, -26.876],
  { clearance: true },
  [180, 0, 0],
);
