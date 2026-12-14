// Millimetres. Origins are in the supplied STEP frame. Bolt offsets and taps
// are in the seated frame with +Y up, including the carriage's as-drawn offset.
export const flexureMounts = {};

const both = (r) => [-r, r];
const grid = (xs, zs) => xs.flatMap((x) => zs.map((z) => [x, z]));
const square = (r) => grid(both(r), both(r));
const cross = (r) => [
  [-r, 0],
  [r, 0],
  [0, -r],
  [0, r],
];
const taps = (points, type, y, dx = 0, dz = 0) =>
  points.map(([x, z]) => ({
    x: x + dx,
    y,
    z: z + dz,
    type,
    label: x || z ? [x, -z].map((n) => +n.toFixed(2)).join(', ') + ' mm' : 'Center',
  }));

function bolted(codes, name, origin, thread, offsets, sockets, rotateX = 0) {
  for (const code of codes) {
    flexureMounts[code] = {
      kind: sockets.length ? 'stage' : 'adapter',
      name,
      origin,
      rotateX,
      pattern: { thread, offsets, label: offsets.length + ' × ' + thread },
      sockets,
    };
  }
}

for (const suffix of ['', '/M']) {
  const metric = !!suffix;
  const large = metric ? 'M6' : '1/4-20';
  const small = metric ? 'M4' : '8-32';
  const tiny = metric ? 'M3' : '4-40';
  const p = metric ? 25 : 25.4;
  const add = (codes, name, origin, offsets, sockets, rotateX) =>
    bolted(
      codes.map((code) => code + suffix),
      name,
      origin,
      large,
      offsets,
      sockets,
      rotateX,
    );

  // The tapped corners are clear of the alignment grooves and plate screws.
  const plate = (x, y, z) => taps(square(17), small, y, x, z);
  const outer = [
    [-2 * p, -2 * p],
    [-p, -2 * p],
    [2 * p, -2 * p],
    [2 * p, 2 * p],
  ];
  // Four of the outer holes also line up with the AMA055 plate. Its fifth
  // position has no tap, so use this common four-screw arrangement.
  const nano = 'Three-axis NanoMax stage';
  add(
    [
      'MAX301',
      'MAX302',
      'MAX303',
      ...(metric ? [] : ['MAX311D']),
      'MAX312D',
      'MAX313D',
      'MAX314',
      'MAX315',
      'MAX316',
      'MDT630A',
      'MDT630B',
      ...(metric ? ['MAX341', 'MAX343'] : []),
    ],
    nano,
    [-59.29804, 41.22272, 0],
    outer,
    plate(-25.2, 62.5, 25.2),
    -90,
  );
  // MAX311D/M alone is exported with its carriage 6 mm farther along CAD Y.
  if (metric)
    add(['MAX311D'], nano, [-59.29804, 41.22272, 0], outer, plate(-25.2, 62.5, 19.2), -90);

  // The older base omits two of the five outer holes. Its remaining three
  // form a 75.6 × 100.8 mm right triangle through Ø8 clearance holes.
  for (const [code, x, y, z, height] of [
    ['MAX311', -3.65257, 0.05032, 5.25741, 62.5],
    ['MAX312', -9.49287, -3.22493, 10.56442, 62.5],
    ['MAX313', -7.64317, 3.32556, 5.13804, 62.5],
    ...(metric ? [['MAX342', -71.63506, -52.99782, 30.56803, 62.48]] : []),
  ]) {
    add(
      [code],
      nano,
      [x, y, z],
      [
        [-1.5 * p, -2 * p],
        [1.5 * p, -2 * p],
        [1.5 * p, 2 * p],
      ],
      plate(-37.8, height, 25.2),
      -90,
    );
  }

  // Slot rows are staggered by one pitch. The two 8.5 mm wide rows are
  // 252 mm apart and take either ten 25 mm or ten 25.4 mm intervals.
  const sixAxis = 'Six-axis NanoMax stage';
  const slots = [
    [-5 * p, -p / 2],
    [-5 * p, 1.5 * p],
    [5 * p, -1.5 * p],
    [5 * p, p / 2],
  ];
  const sixTaps = (side) => [
    ...taps(grid([46.6 * side], [-40.3, 65.7]), large, 147),
    ...taps(square(12.5), small, 147, 45.1 * side, 48.2),
  ];
  add(
    ['MAX601D', 'MAX602D', 'MAX603D', 'MAX611', 'MAX612', 'MAX613'],
    sixAxis,
    [135.4, 60.3, 12],
    slots,
    sixTaps(1),
    90,
  );
  if (metric) {
    for (const [code, origin, yaw = 0] of [
      ['MAX601/M', [-78.09647, -142.41131, 36.81206], -90],
      ['MAX602/M', [-84.64622, -105.59559, 65.67142]],
      ['MAX603/M', [-45.21939, -152.67129, -22.22241]],
      ['MAX604/M', [11.86263, -138.85089, -13.07703], -90],
      ['MAX605/M', [-173.76759, -150.773, 44.32105]],
      ['MAX606/M', [-82.7383, -168.54326, 8.35899]],
      ['MAX607/M', [-96.44782, -130.58437, 38.46077], -90],
      ['MAX608/M', [-74.27289, -153.90971, -6.04991]],
      ['MAX609/M', [-104.79344, -122.73011, -11.1276]],
    ]) {
      flexureMounts[code] = {
        kind: 'stage',
        name: sixAxis,
        origin,
        rotationXYZ: [0, yaw, 0],
        pattern: { thread: large, offsets: slots, label: '4 × M6' },
        sockets: sixTaps(1),
        relief: [14.1, 45.1, 3.5],
        rest: 0.4,
      };
    }
    for (const [code, origin] of [
      ['MAX607L', [63.23068, -72.20202, -38.86509]],
      ['MAX609L', [-61.08884, -35.80316, 2.00778]],
    ])
      add(
        [code],
        sixAxis,
        origin,
        slots.map(([x, z]) => [-x, z]),
        sixTaps(-1),
      );
  }

  const micro = 'Three-axis MicroBlock stage';
  // Reference the first screw so all three slots also fit the AMA181,
  // which has no tap at the center of the triangle.
  const triangle = [
    [0, 0],
    [2 * p, 0],
    [2 * p, -2 * p],
  ];
  add(
    ['MBT616'],
    micro,
    metric ? [-6.72054, 2.74173, 78.41815] : [4.0556, 3.40241, 72.47181],
    triangle,
    plate(p - 12.5, 62.48, -p - 12.5),
  );
  if (metric)
    add(['MBT616D'], micro, [50.80164, 34.06833, 90.80077], triangle, plate(12.5, 62.5, -37.5));

  add(
    ['APB301', 'APB302'],
    'Piezo dither block',
    [27.5, -3.5, -27.5],
    grid(both(1.5 * p), [0, -p, p]),
    plate(0, 62.5, 0),
  );

  const flex = '5 mm NanoFlex stage';
  for (const [codes, origin, height, shift] of metric
    ? [
        [['NFL5D'], [5.01865, -12.48732, -37.5], 30, 0],
        [['NFL5DP20', 'KPZNFL5', 'TPZNFL5'], [-2.79103, -3.86271, -37.5], 30, 0],
        [['NFL5DP20S', 'TSGNFL5'], [0.12911, -4.81345, -37.5], 30, 0],
      ]
    : [
        [['NFL5DP20'], [-126.03004, -7.56366, 37.3079], 29.5, 0],
        [['NFL5DP20S'], [0.12911, -4.81345, -37.5], 30, -0.2],
      ])
    add(codes, flex, origin, grid([0], both(p)), [
      ...taps(grid(both(p), [0]), large, height, 0, shift),
      ...taps(square(metric ? 17 : 19.05), small, height, 0, shift),
    ]);

  add(
    ['LPS710E'],
    'Amplified piezo stage',
    [-183.38019, 31.47634, 90.16361],
    grid(both(2.5 * p), [0]),
    taps(square(p / 4), tiny, 30.4),
  );

  // The LPS710 has no center tap. Index both plate patterns from the first screw.
  const offset = p / 4;
  const lip = metric ? [-80.84471, 28.80372, 57.67403] : [-115.78068, 32.11101, 27.54118];
  const lps = [0, p / 2];
  bolted(['LPSA4' + suffix], 'Piezo mounting plate', lip, tiny, grid(lps, lps), [
    ...taps(square(p / 2), small, 6, offset, offset),
    ...(metric
      ? taps(
          [...grid(both(20), both(p / 2)), ...grid(both(p / 2), both(20))],
          tiny,
          6,
          offset,
          offset,
        )
      : []),
  ]);
  if (metric)
    bolted(
      ['LPSA1/M'],
      'Microscope slide holder',
      [-15.34842, 55.8577, 89.70272],
      tiny,
      [
        [0, 0],
        [12.5, 12.5],
      ],
      [],
    );

  bolted(['PD3T' + suffix], 'ORIC stage plate', [0, 0, 0], small, grid(both(p), [0]), [
    ...taps([[0, 0]], large, 5),
    ...taps(grid(both((3 * p) / 4), both(p / 4)), small, 5),
    ...taps(square(15), '4-40', 5),
  ]);
  if (metric) bolted(['PD3Z/M'], 'ORIC Z bracket', [3, 0, 0], small, grid([0], both(25)), []);

  const plateHalfPitch = metric ? 5.2705 : 5.3;
  const plateHoles = [0, 2 * plateHalfPitch];
  add(['PY005'], 'Five-axis kinematic platform', [0, -7.62, 0], grid([0], both(p / 2)), [
    ...taps([...square(p / 2), ...grid(both(0.75 * p), both(p / 4))], small, 27.305),
    ...taps(grid(both(15.1892), [0]), metric ? 'M4' : '4-40', 27.305),
    ...(metric
      ? [
          ...taps(grid(both(14.84801), both(8.5725)), small, 27.305),
          ...taps(grid(both(23.41291), both(17.67753)), small, 27.305),
          ...taps(square(plateHalfPitch), 'M3', 27.305, 0, -4.31952),
        ]
      : []),
  ]);

  // STEP gives the M3 square as 10.541 mm on MMP1/M and 10.6 mm on MMP1.
  bolted(
    ['MMP1' + suffix],
    'Flexure mounting plate',
    metric ? [-38.878, 18.53795, -1.49175] : [24.7, 0, -35.3],
    'M3',
    grid(plateHoles, plateHoles),
    [
      ...taps(square(metric ? 17.018 : 17), small, 4, plateHalfPitch, plateHalfPitch),
      ...taps(
        metric
          ? [
              ...grid(both(20), [-22.5, -7.5, 7.5, 22.5]),
              ...grid([-22.5, -7.5, 7.5, 22.5], both(20)),
            ]
          : square(10),
        tiny,
        4,
        plateHalfPitch,
        plateHalfPitch,
      ),
    ],
  );

  const onRotor = (code, origin, sockets) =>
    bolted([code + suffix], 'Flexure top plate', origin, 'M3', grid([0, 10.6], [0, 10.6]), sockets);
  const topTaps = (points, type, y) => taps(points, type, y, 5.3, 5.3);
  const row = [-p, 0, p];
  onRotor('RB13P1', metric ? [-3.09912, -2.05676, -35.3] : [24.7, 0, -35.3], [
    ...topTaps([...grid(row, row), ...square(p / 2)], large, 6),
    ...topTaps([...grid(row, both(p / 2)), ...grid(both(p / 2), row)], small, 6),
  ]);
  onRotor(
    'AMA092',
    metric ? [-25.80264, -26.76503, -22.12786] : [-29.50313, -22.94331, -22.77158],
    [
      ...topTaps(square(12.7), small, 17.5),
      ...(metric
        ? topTaps(
            [...grid(both(19.75), [-20, -10, 10, 20]), ...grid(both(9.5), both(20))],
            tiny,
            17.5,
          )
        : []),
    ],
  );
  for (const [code, origin] of [
    ['AMA001', metric ? [6.96254, -15.84561, -15.17491] : [8.81049, -13.7668, -17.56236]],
    ['AMA003', metric ? [16.68037, -0.12361, -35.3] : [24.7, 0, -35.3]],
    ['AMA005', metric ? [18.51206, -0.68794, -35.3] : [9.90609, -12.90385, -18.72677]],
  ]) {
    const shifted = code === 'AMA001' && metric;
    const columns = code === 'AMA003' && !metric ? both(17) : [-17, 0, 17];
    const tinyColumns = metric
      ? [-52.5, -37.5, -22.5, -7.5, 7.5, 22.5]
      : code === 'AMA005'
        ? [-70, -50, -30, -10, 10]
        : [-50, -30, -10, 10];
    onRotor(code, origin, [
      ...taps(grid(columns, both(17)), small, 4, shifted ? 5.9307 : 5.3, shifted ? 5.4705 : 5.3),
      ...topTaps(grid(tinyColumns, both(metric ? 20 : 10)), tiny, 4),
    ]);
  }

  add(
    ['PY005A1'],
    'Five-axis slotted base',
    [0, -4.572, 0],
    grid(both(1.5 * p), [0]),
    taps(cross(12.7), large, 9.144),
  );
  add(
    ['PY005A2'],
    'Five-axis pedestal base',
    [0, -15.621, 0],
    cross(p),
    taps(
      [
        [0, -8.376],
        [0, 17.024],
      ],
      large,
      31.242,
    ),
  );
  // Both kit exports have a 50.8 mm slot span with tighter clearance than the standalone base.
  bolted(
    ['PY005-K1' + suffix],
    'Five-axis flexure stage',
    [-32.65042, 17.03337, -43.66057],
    '1/4-20',
    cross(25.4),
    taps(square(17.018), small, 62.547, 0.0295, -0.28363),
  );
  add(
    ['PY004'],
    'Pitch and yaw platform',
    [0, 0, 0],
    [
      [-p / 2, -p],
      [-p / 2, p],
      [1.5 * p, -p],
    ],
    [
      ...taps(grid(both(p), [-2 * p, -p, 0, p]), large, 25),
      ...taps(grid(both(2 * p), [-2 * p, -p, 0, p]), large, 25),
      ...taps(grid([0], [-p, 0, p, 2 * p]), large, 25),
    ],
  );

  const vx = 'PY004VX' + suffix;
  const vxOrigin = metric ? [-67.99732, -7.78235, 12.78078] : [-68.19732, -7.78235, 12.38078];
  bolted(
    [vx],
    'Vacuum pitch and yaw platform',
    vxOrigin,
    large,
    [
      [0, 0],
      [0, 2 * p],
      [2 * p, 0],
    ],
    taps(
      [
        ...grid([-2 * p, -p], [-2 * p, -p, 0, p, 2 * p]),
        ...grid([p, 2 * p], [-2 * p, -p, 0, p]),
        ...grid([0], [-p, 0, p, 2 * p]),
      ],
      large,
      25.00264,
      p / 2 + (metric ? 0.00471 : -0.00472),
      p,
    ),
  );
  flexureMounts[vx].relief = [metric ? 39.6 : 39.8, metric ? 47.1 : 47.5, 17];
  flexureMounts[vx].rest = 1;

  // The height adapters use the NanoMax outer pattern, reflected in Z.
  const riserTaps = [
    [-38.9, -38.9],
    [-38.9, 11.9],
    [-37.7, 37.3],
    [11.9, -38.9],
    [11.9, 11.9],
    [37.3, -12.7],
    [37.3, 37.3],
  ];
  for (const [code, height, origin] of [
    ['AMA554', 50, metric ? [-18.55652, -33.60862, 4.95351] : [-21.43337, -30.12853, 4.10727]],
    ['AMA557', 35, metric ? [7.90562, -24.77035, -15.0148] : [-41.4184, -36.26381, 18.82131]],
  ])
    add(
      [code],
      'NanoMax height adapter',
      origin,
      [...outer.map(([x, z]) => [x, -z]), [2 * p, -p]],
      taps(riserTaps, large, height),
    );

  add(
    ['AP180'],
    'Adjustable angle plate',
    [-23.25784, -15.06289, 19.57273],
    grid(both(p), both(p / 2)),
    [],
  );
  // The right slot is displaced 0.15 mm in Z. Split that error across the pair.
  add(['PD3B'], 'ORIC stage base', [0, 0, 0.075], grid(both(1.5 * p), [0]), [
    ...taps([[0, 0]], large, 9.5, 0, -0.075),
    ...taps([...cross(p / 2), [-p, 0], [p, 0]], small, 9.5, 0, -0.075),
  ]);
  add(
    ['PD1B3'],
    'Universal ORIC stage base',
    [0, 0, 0],
    [
      [-p, -p],
      [0, -p],
      [0, p],
      [p, p],
    ],
    [
      ...taps([...grid(both(p), both(p / 2)), [-p / 2, p], [p / 2, -p]], large, 10),
      ...taps(
        [
          [-p, 0],
          [-p, p],
          [p, 0],
          [p, -p],
        ],
        small,
        10,
      ),
    ],
  );
  flexureMounts['PD1U' + suffix] = {
    kind: 'adapter',
    name: 'ORIC adapter plate',
    origin: [0, 8.5, 0],
    rotateX: 180,
    clearance: true,
    sockets: [],
  };
  for (const code of ['PD1B', 'PD1B2']) {
    flexureMounts[code + suffix] = {
      kind: 'adapter',
      name: 'ORIC stage adapter',
      origin: [0, 0, 0],
      ...(code === 'PD1B' ? { clearance: true } : { base: large }),
      sockets: taps(grid([0], both(p / 2)), small, 9.5),
    };
  }

  // Mount the larger actuators by the central magnet tap. The central
  // opening in the opposite flange is unthreaded between the two small taps.
  for (const [code, z, length] of [
    ['VC125C', -25.4, 38.1],
    ['VC250', metric ? 25.4 : -19.05, 44.45],
    ['VC500', metric ? 38.4175 : -31.75, 69.85],
    ['VC625', metric ? 44.45 : -38.1, 82.55],
  ]) {
    flexureMounts[code + suffix] = {
      kind: 'adapter',
      name: 'Voice coil actuator',
      origin: [0, 0, z],
      rotateX: z > 0 ? 90 : -90,
      base: large,
      sockets: taps(grid(both(p / 4), [0]), small, length),
    };
  }
  // The smaller coils have a full-depth tap on the flange. The magnet
  // threads have model-specific penetration limits, so leave that end free.
  for (const code of ['VC063', 'VC063B', 'VC125', 'VC125B', 'VC190', 'VC380']) {
    const z = metric && code === 'VC063' ? -8.636 : metric && code === 'VC125' ? -14.986 : 12.7;
    flexureMounts[code + suffix] = {
      kind: 'adapter',
      name: 'Voice coil actuator',
      origin: [0, 0, z],
      rotateX: z > 0 ? 90 : -90,
      base: tiny,
      sockets: [],
    };
  }
}

const m6 = (codes, name, origin, offsets, sockets) =>
  bolted(codes, name, origin, 'M6', offsets, sockets);
const longBase = grid(both(25), both(37.5));
m6(
  ['MBT501'],
  'MicroBlock fifth axis',
  [55.3, 0, -45.7],
  longBase,
  taps(grid(both(25.2), [-37.4]), 'M6', 50.05),
);
m6(
  ['MBT402D/M'],
  'Four-axis MicroBlock stage',
  [-47.2, 0, -45.3],
  longBase,
  taps(grid(both(20), [-22.5, -7.5, 7.5, 22.5]), 'M3', 62.48722, 13.05, -14.55006),
);

for (const [codes, origin] of [
  [['RB13/M'], [-8.36785, -35.148, 11.66842]],
  [
    ['RB13D/M', 'RB13MP/M', 'RB13S/M'],
    [-3.98151, -44.98773, 16.03878],
  ],
])
  m6(
    codes,
    'RollerBlock stage',
    origin,
    [
      [0, 0],
      [25, -25],
      [25, -50],
    ],
    taps(square(17), 'M4', 61.91573, -50.39017, -36.5),
  );

for (const [code, origin, dx, dz, y] of [
  ['NBM413/M', [35.89675, 38.61915, 245.2647], -39, 0.4, 112.5],
  ['NBM513/M', [-7.37343, 0.73478, 186.55958], -35.5074, 3.29011, 112],
  ['NBM613/M', [-84.64772, -91.98143, 38.33311], -35.5074, 3.29011, 112],
])
  m6(
    [code],
    'NanoBlock manipulator',
    origin,
    grid(both(62.5), both(25)),
    taps(grid(both(20), [-22.5, -7.5, 7.5, 22.5]), 'M3', y, dx, dz),
  );

// Table platforms use two slots in the foot and six taps on the grooved deck.
for (const [letter, origin, y] of [
  ['A', [-88.32439, 2.26917, 10.74], 62.525],
  ['B', [-3.55228, -21.18647, 13.84016], 66.925],
  ['C', [-6.13615, -39.62657, 17.89883], 81.398],
  ['D', [2.71724, -56.29378, 3.48953], 112.398],
  ['E', [-27.79102, -92.96128, 13.48574], 158.048],
  ['F', [-46.57123, -103.865, 27.8483], 162.398],
  ['G', [-19.42342, -73.70014, 53.9354], 189.298],
])
  m6(
    ['AMA029' + letter + '/M'],
    'Grooved table platform',
    origin,
    grid(both(25), [0]),
    taps(grid(both(20), [-12.5, 0, 12.5]), 'M3', y),
  );

m6(
  ['AMA023/M'],
  '12 mm table mount',
  [4.16498, -12.74461, 17.55773],
  grid([-25, 0, 25], [0]),
  taps(
    [
      [-7.4, 0],
      [32.6, 0],
    ],
    'M3',
    62.5,
  ),
);
m6(
  ['AMA025/M'],
  '25 mm table mount',
  [-6.95837, -29.52204, -12.5],
  grid([-25, 0, 25], [0]),
  taps(grid(both(20), both(7.5)), 'M3', 62.5, 12.6),
);
m6(
  ['AMA035'],
  'Force sensor post',
  [-1.77486, -5.74119, 1.44013],
  grid([0], both(25)),
  taps(grid([-12.5, 0, 12.5], both(20)), 'M3', 87.5),
);
m6(
  ['AMA036/M'],
  'Grooved platform post',
  [3.03057, -27.96316, 10.60471],
  grid([0], both(25)),
  taps(square(5.3), 'M3', 93.5),
);

// Both 055 plates have the same 50 mm slot square. Their threaded grids
// are offset 2 mm from the slot centers.
for (const [code, origin, type] of [
  ['AMA055/M', [-47.13252, -17.5689, 8.27462], 'M6'],
  ['AMA055', [-24.01022, -18.36863, -3.38338], '1/4-20'],
])
  m6(
    [code],
    'NanoMax to NRT plate',
    origin,
    square(25),
    taps(
      [
        ...grid([-50, -25, 25, 50], both(50)),
        [-50, 0],
        [0, 0],
        [50, 0],
        [-34.5, -36],
        [-34.5, 14],
        [40.5, -36],
      ],
      type,
      6.4,
      2,
    ),
  );
m6(
  ['AMA555/M'],
  'NanoMax to NST plate',
  [-17.98001, -25.46879, 35.26474],
  square(25),
  taps(
    [...grid([-125, -100, 75, 125], both(50)), [-125, -25], [125, -25], [125, 0], [125, 25]],
    'M6',
    10.75,
  ),
);
m6(['AMA560/M'], 'Vertical NanoMax bracket', [-11.69395, -65.52524, 18.43351], square(25), []);
m6(
  ['AMA181/M'],
  'Flexure height adapter',
  [10.74929, 9.55751, 55.05271],
  longBase,
  taps(
    [
      [-12.5, 37.5],
      [37.5, 37.5],
      [37.5, -12.5],
    ],
    'M6',
    13.5,
  ),
);
bolted(
  ['AMA181'],
  'Flexure height adapter',
  [-77.55726, 0.72423, 33.79005],
  '1/4-20',
  grid(both(25.4), both(38.1)),
  taps(
    [
      [-12.9, 37.5],
      [37.9, 37.5],
      [37.9, -13.3],
    ],
    '1/4-20',
    13.5,
  ),
);

for (const [code, origin, y, base] of [
  ['APF705', [-75.02677, 9.983, 40.63973], 18.00133, 'M3'],
  ['APF705C', [0, -9.175, 5], 18.35, 'M3'],
  ['APF710', [-40.95848, 10.44772, 24.79322], 18.00361, 'M3'],
  ['APF710C', [0, -9.35, 5], 18.7, 'M3'],
  ['APFH720', [48.12073, 51.8548, 87.47884], 30, 'M4'],
  ['APFH720C', [1021.72172, 1016.22572, 1028.55519], 30, 'M4'],
])
  flexureMounts[code] = {
    kind: 'adapter',
    name: 'Amplified piezo actuator',
    origin,
    base,
    sockets: taps([[0, 0]], base, y),
  };

// Use the single post tap on the fixed side of the rotary stage, clear of
// the cage holes, locking screws and rotating platform.
for (const [code, origin, rotateX] of [
  ['PDR1', [-20, -92.11677, 66.69849], 180],
  ['PDR1/M', [-20, -75.38281, 66.69849], 180],
  ['PDR1V/M', [0, 7, -20], -90],
  ['PDXR1', [-66.16519, 34.66148, 87.58668], 90],
  ['PDXR1/M', [-80.83598, 37.31984, 93.6122], 90],
])
  flexureMounts[code] = {
    kind: 'adapter',
    name: 'ORIC rotation stage',
    origin,
    rotateX,
    base: code.endsWith('/M') ? 'M4' : '8-32',
    sockets: [],
  };

// These controllers ship on slotted feet. Seat two screws along the exposed slot.
for (const [codes, origin] of [
  [
    ['TBD001', 'TPA101', 'TSG001', 'TST001', 'TST101'],
    [-15.5, -7.85, -30],
  ],
  [['TDC001'], [-70.30332, -21.53411, 7.43868]],
  [['TSC001'], [75.5, -7.85, -30]],
])
  m6(codes, 'T-Cube with slotted base', origin, grid([0], both(12.5)), []);
bolted(
  ['TIM101'],
  'Piezo controller with slotted base',
  [39.60609, 25.76791, 59.0932],
  'M6',
  grid(both(50), [0]),
  [],
  -90,
);

// DRV010's export includes the complete translation stage and its mounting pair.
bolted(
  ['DRV010'],
  'Micrometer-driven translation stage',
  [48.58023, -2.21734, 50.16422],
  '1/4-20',
  grid(both(38.1), [0]),
  taps(grid([-25.4, 0, 25.4], [-25.4, 0, 25.4]), '1/4-20', 25),
);

bolted(
  ['APR001/M'],
  'Pitch and roll platform',
  [58, -43.525, -46],
  '1/4-20',
  grid([0], both(25.4)),
  taps(grid(both(20), [-22.5, -7.5, 7.5, 22.5]), 'M3', 62.525),
);
bolted(
  ['APY001/M'],
  'Pitch and yaw platform',
  [-76.6267, 22.06403, -51.04375],
  'M6',
  grid([0], both(25)),
  taps(grid([-22.5, -7.5, 7.5, 22.5], both(20)), 'M3', 62.63058),
  -90,
);
bolted(
  ['APY002/M'],
  'Pitch and yaw platform',
  [-76.6267, 22.06403, -50.56875],
  '1/4-20',
  grid([0], both(25.4)),
  taps(grid([-22.5, -7.5, 7.5, 22.5], both(20)), 'M3', 62.15558),
  -90,
);

// APT600 manual §5.5.2. Use a fixed top accessory tap in the inverted pose.
for (const [codes, origin] of [
  [['APT601/M'], [-64.80825, 112.46854, 15.55788]],
  [
    ['APT602/M', 'APT603/M'],
    [-71.17247, 69.15953, 49.51853],
  ],
  [['APT604/M'], [-13.85293, 68.76467, 18.36121]],
  [
    ['APT605/M', 'APT606/M'],
    [-72.615, 72.44828, 48.04541],
  ],
  [['APT607/M'], [-59.66076, 126.5879, 3.24913]],
  [
    ['APT608/M', 'APT609/M'],
    [-88.02815, 102.21959, 35.95253],
  ],
]) {
  for (const code of codes)
    flexureMounts[code] = {
      kind: 'adapter',
      name: 'Inverted APT six-axis stage',
      origin,
      rotateX: 180,
      inverted: true,
      base: 'M6',
      sockets: [],
    };
}
