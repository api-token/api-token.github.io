// Millimetres, Y up. Origins and moving-plate offsets are in the supplied CAD
// position. The product drawings identify the taps (including cosmetic threads).
const grid = (xs, zs) => xs.flatMap((x) => zs.map((z) => [x, z]));
const both = (r) => [-r, r];
const square = (r) => grid(both(r), both(r));
const cross = (r) => [...grid(both(r), [0]), ...grid([0], both(r))];
const center = [[0, 0]];
const ring = (r, count, start = 0) =>
  Array.from({ length: count }, (_, i) => {
    const a = (start / 180 + (2 * i) / count) * Math.PI;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
const taps = (points, y, type, dx = 0, dz = 0) =>
  points.map(([x, z]) => ({
    x: x + dx,
    y,
    z: z + dz,
    type,
    label: x || z ? [x, -z].map((n) => +n.toFixed(2)).join(', ') + ' mm' : 'Center',
  }));

// Unlike a square, a pair or a rectangle can fit at one clocking but not
// another. Return offsets in the supporting plate's frame for all fasteners.
export function stageBoltOffsets(pattern, thread, turn = 0) {
  if (thread !== pattern.thread || turn % 90 !== 0) return null;
  const quarter = (((turn / 90) % 4) + 4) % 4;
  return pattern.offsets.map(([x, z]) => {
    for (let i = 0; i < quarter; i++) [x, z] = [z, -x];
    return [x || 0, z || 0];
  });
}

export const stageMounts = {};

for (const metric of [true, false]) {
  const suffix = metric ? '/M' : '';
  const large = metric ? 'M6' : '1/4-20';
  const small = metric ? 'M4' : '8-32';
  const tiny = metric ? 'M3' : '4-40';
  const p = metric ? 25 : 25.4;
  const h = p / 2;
  const row = [0, -p, p];
  const thirteen = [...grid(row, row), ...square(h)];
  const seven = [...center, ...grid(both(h), [0, -h, h])];
  const pattern = (offsets, label) => ({ offsets, label, thread: large });
  const add = (code, name, origin, joint, sockets, orientation) => {
    stageMounts[code + suffix] = { kind: 'stage', name, origin, ...joint, sockets, ...orientation };
  };

  // Both DT12 meshes use the same oblique frame. The drawings distinguish
  // M4 from 8-32 despite the identical CAD bore diameters. The reference axes
  // come from the tapped base and the transverse adjuster.
  add(
    'DT12',
    '12.7 mm dovetail translation stage',
    [2.03104, -35.75953, -3.20101],
    { base: small },
    taps(center, 14.76789, small, -0.025),
    { rotationXYZ: [89.762587, 10.986181, -33.634885] },
  );
  add(
    'DT12V',
    '12.7 mm vacuum dovetail translation stage',
    metric ? [15.29509, 18.7357, 26.94741] : [-12.7, 0, 0],
    { base: small },
    taps(center, 14.81789, small),
  );

  const dovetail = { pattern: { spacing: 50.6, clearance: 7.5 } };
  add(
    'DT25',
    '25 mm dovetail translation stage',
    metric ? [-37.5, -21.88107, 0.25] : [-9.02525, 37.5, 0],
    dovetail,
    taps(thirteen, 19.5, large, metric ? 0.0574 : -0.17555, metric ? 0 : 0.0574),
    { rotateX: 90 },
  );
  add(
    'DTS25V',
    '25 mm vacuum dovetail translation stage',
    [0, 0, 0],
    dovetail,
    taps(thirteen, 20, large),
  );
  add(
    'DTS50V',
    '50 mm vacuum dovetail translation stage',
    [0, 0, 0],
    dovetail,
    taps([...thirteen, ...grid(both(h), both(3 * h))], 20, large),
  );

  // MS1S has a separate central bottom tap between the two small counterbores.
  add('MS1S', 'Side-actuated miniature translation stage', [0, -5.842, 0], { base: small }, [
    ...taps([...center, ...square(metric ? 6.2484 : h / 2)], 18.415, small),
    ...taps(grid([-5.588, 5.715], [0]), 18.415, tiny),
  ]);
  // MS103: the #6-32 outer taps on the imperial plate are outside the supported thread set.
  add('MS103', 'MS stage adapter plate', [0, -4.1275, 0], { clearance: true }, [
    ...taps(
      grid(metric ? [-6.35, 6.1468] : both(6.35), both(metric ? 6.2484 : 6.35)),
      8.255,
      small,
    ),
    ...taps(metric ? square(12.192) : [], 8.255, small),
    ...taps(grid([-10.795, -2.54, 2.54, 10.795], both(5.08)), 8.255, tiny),
  ]);

  for (const code of ['LNR25D', 'LNR25M', 'LNR25ZFS'])
    add(
      code,
      '25 mm TravelMax translation stage',
      [0, 0, 0],
      { base: large },
      taps(seven, 20, large),
    );

  // Reference the single slot opposite the paired slots. On the longer inch
  // plate, center the 177.8 mm bolt pattern in the slots 177.5 mm apart.
  const lnrHoles = [...grid(row, row), ...grid([0], both(h)), ...grid(both(38.1), [0])];
  const lnrName = '50 mm TravelMax translation stage';
  const lnrSlots = (depth) => ({
    pattern: pattern([...center, ...grid(both(p), [depth])], '3 slots · ' + depth + ' mm apart'),
  });
  for (const [code, x, y, z] of [
    ['LNR502', 50, 0, 72.5],
    ['LNR502E', -80.14004, 0.18145, -53.1934],
  ]) {
    add(code, lnrName, [x, y, z - 5 * h], lnrSlots(5 * p), taps(lnrHoles, 37, large, 0, 5 * h));
  }
  // CAD center of the moving plate, base height and distance from the single slot.
  const lnrS = [50.16422, -14.21734, -48.58023, metric ? 100 : 101.55];
  const lnrSE = metric ? [50, -12, -50, 99.9] : [56.69592, -8.50153, -55.91015, 101.55];
  for (const [code, [x, y, z, dz]] of [
    ['LNR50S', lnrS],
    ['LNR50K1', lnrS],
    ['LNR50SE', lnrSE],
    ['LNR50SEK1', lnrSE],
    ...(metric ? [['LNR50SP100S', [19.26602, 9.44886, 143.51238, 99.9]]] : []),
  ]) {
    add(
      code,
      lnrName,
      [x, y, z - dz],
      lnrSlots(metric ? 175 : 177.8),
      taps(lnrHoles, 37, large, 0, dz),
    );
  }
  // The SP100 export has the drive along X. Its single slot is at +X.
  if (metric)
    add(
      'LNR50SP100',
      lnrName,
      [101.50758, 2.95386, 50.6387],
      lnrSlots(175),
      taps(lnrHoles, 37, large, 0, 99.9),
      { rotationXYZ: [0, 90, 0] },
    );

  // These manual stages take 1/4-20 cap screws 3 inches apart even where
  // the moving plate has M6 taps. The counterbores run across X in CAD.
  const manualLnr = metric
    ? [
        ['LNR50', [1.75609, 11.36629, 52.99768]],
        ['LNR50MP20', [-87.11024, 19.73559, 94.20525]],
        ['LNR50MP40', [-46.35185, 3.24886, 83.89844]],
        ['LNR50MP100', [0.35781, -13.7679, 70.81133]],
        ['LNR50MP40S', [-52.72139, -4.62546, 92.60926]],
        ['LNR50MP100S', [45.69435, -7.44197, 42.59011]],
      ]
    : [['LNR50M', [0, 0, 0]]];
  for (const [code, origin] of manualLnr)
    add(
      code,
      lnrName,
      origin,
      {
        pattern: {
          offsets: grid([0], both(38.1)),
          thread: '1/4-20',
          label: '2 counterbores · 76.2 mm apart',
        },
      },
      taps(lnrHoles, 25, large),
      { rotationXYZ: [0, 90, 0] },
    );

  // M30XY's imperial mesh has no bore metadata. The drawing and circular
  // openings at the two faces give the same grids as M30X.
  const five = [...row, ...both(2 * p)];
  const motor = { pattern: { spacing: 4 * p, clearance: metric ? 6.6 : 6.7564, thread: large } };
  add(
    'M30X',
    '30 mm motorized translation stage',
    [0, -0.1, 0],
    motor,
    taps(grid(five, five), 25, large),
  );
  add('M30XY', '30 mm motorized XY stage', [0, 0, 0], motor, taps(grid(five, five), 40, large));

  add(
    'RP03',
    'Ø4.3″ rotation stage',
    [0, -1.2573, 0],
    { pattern: { spacing: 4 * p, clearance: 6.731, thread: large } },
    [
      ...taps(thirteen, 17.7673, large),
      ...taps(
        [
          ...grid(both(h), row),
          ...grid(row, both(h)),
          ...cross(3 * h),
          ...(metric ? ring(38.1, 8, 22.5) : []),
        ],
        17.7673,
        small,
      ),
    ],
  );
  add(
    'QRP02',
    'Rotation platform with two hard stops',
    [-2.64244, -6.59597, 5.87558],
    { pattern: { spacing: 2 * p, clearance: 6.731, thread: large } },
    [
      ...taps([...center, ...square(h)], 25.4, large),
      ...taps([...cross(h), ...(metric ? cross(17.526) : [])], 25.4, small),
    ],
  );
  add(
    'PR005',
    'Compact fine rotation stage',
    metric ? [0, 0, 0] : [-0.88393, -1.98681, -5.23069],
    { pattern: pattern(square(h).slice(0, 3), '3 clearance holes · ' + p + ' mm right angle') },
    [
      ...taps(center, 19.05, small),
      ...taps([...cross(metric ? 6 : 6.35), ...square(metric ? 6 : 6.35)], 19.05, tiny),
    ],
  );

  add(
    'AMA562',
    'NanoMax to TravelMax / NRT adapter',
    metric ? [-30.53066, -21.92737, 4.55818] : [56.4, 0, -55.6],
    { pattern: { spacing: 2 * p, clearance: metric ? 7 : 7.14248, thread: large } },
    taps(
      metric
        ? [
            [-51.2, 49.6],
            [-26, 49.6],
            [49.6, 49.6],
            [49.6, -26],
            [49.6, -51.2],
          ]
        : [
            [-51.6, 49.2],
            [-26.6, 49.2],
            [49.4, 49.2],
            [49.4, -26.8],
            [49.4, -51.8],
          ],
      10,
      large,
    ),
  );
  add(
    'TTR001SP1',
    'TTR001 height adapter',
    [31.25, 0, 31.25],
    { pattern: pattern(cross(p), '4 clearance holes · ' + 2 * p + ' mm cross') },
    taps(square(p), 25, large),
  );

  // TTR001 has three feet. Reference the first bolt so it also fits its
  // height adapter, which has no center tap. The metric top is clocked in CAD.
  const ttrRow = [0, -h, h, -p, p];
  const ttrAngle = metric ? Math.atan2(2.24637, 12.2965) : 0;
  const cos = Math.cos(ttrAngle),
    sin = Math.sin(ttrAngle);
  const ttrTaps = grid(ttrRow, ttrRow)
    .filter(([x, z]) => Math.abs(x) !== p || Math.abs(z) !== p)
    .map(([x, z]) => [x * cos + z * sin, z * cos - x * sin]);
  add(
    'TTR001',
    'Tip, tilt and rotation stage',
    [-4.08906 - p, -7.50446, 7.25616 - p],
    {
      pattern: pattern(
        [
          [0, 0],
          [2 * p, 0],
          [2 * p, 2 * p],
        ],
        '3 clearance holes · ' + 2 * p + ' mm right angle',
      ),
    },
    taps(ttrTaps, 37.5, small, p, p),
  );

  // The two-screw series use the first bolt as datum. For PT1/M, center the
  // 25 mm screw pair inside the two Ø6.731 bores on 25.4 mm centers.
  const variantCode = (family, variant) =>
    variant.startsWith('-') ? family + suffix + variant : family + variant + suffix;
  const pair = {
    pattern: pattern(
      [
        [0, 0],
        [0, p],
      ],
      '2 clearance holes · ' + p + ' mm apart',
    ),
  };
  const mtBase = [-14.01336, -4.48598, -11.79928];
  const mtMetric = [6.86578, -3.68963, -20.30782];
  for (const [variant, origin, dx, dz, height] of [
    ['', metric ? mtMetric : mtBase, -0.00955, metric ? -0.01857 : 0, 20.574],
    ['A', mtBase, -0.00955, 0, 20.574],
    ['B', metric ? [7.27949, -3.50922, -20.09518] : mtBase, -0.00955, 0, 20.574],
    ['-Z8', metric ? mtMetric : mtBase, metric ? -0.00955 : -0.127, 0, metric ? 20.574 : 20.32],
    ['-Z9', metric ? mtMetric : mtBase, metric ? -0.00955 : -0.127, 0, 20.574],
  ]) {
    // The MT1A/M actuator bracket extends 0.21 mm below the foot.
    if (variant === 'A' && metric) continue;
    const code = variantCode('MT1', variant);
    stageMounts[code] = {
      kind: 'stage',
      name: '12.7 mm translation stage',
      origin,
      rotationXYZ: [0, 0, 90],
      ...pair,
      sockets: taps(seven, height, large, dx, h + dz),
    };
  }

  // MT1-Z7 has inch base clearances. The drawing specifies 1/4-20 taps,
  // and the STEP carriage has 12.4968 mm half-spacing.
  if (!metric) {
    const half = 12.4968;
    add(
      'MT1-Z7',
      '12.7 mm translation stage',
      [-30.607, 0, -43.18],
      pair,
      taps([...center, ...grid(both(half), [0, -half, half])], 20.574, large, -0.04322, h),
    );
  }

  // The drawing and mesh show 16 taps. Some outside rows are split by
  // nearby features and missing from the extracted bore list.
  const ptHoles = [...grid(both(h), row), ...grid(both(p), both(h)), ...grid(row, both(3 * h))];
  for (const [variant, x, y, z, dx, dz] of [
    ['', -26.416, 0, metric ? -30.3391 : -30.48, -0.00397, metric ? 0.0066 : 0.5842],
    [
      'A',
      metric ? 0 : -26.416,
      metric ? -6.731 : 0,
      metric ? 30.48 : -30.48,
      metric ? 0.00238 : -0.00397,
      metric ? 0.03495 : -0.08745,
    ],
    ['B', -26.416, 0, -30.48, metric ? -0.00397 : 0.00238, metric ? -0.08745 : 0],
    ['-Z7', 0, 6.731, 30.48, -0.01148, metric ? -0.00324 : 0.0014],
    ['-Z8', -26.416, 0, -30.48, -0.00397, -0.08745],
    ['-Z9', -26.416, 0, -30.48, -0.00397, metric ? 0.04896 : 0.04774],
  ]) {
    const code = variantCode('PT1', variant);
    const inverted = variant === '-Z7';
    stageMounts[code] = {
      kind: 'stage',
      name: '25 mm translation stage',
      origin: [x, y, z + (inverted ? h : -h)],
      rotateX: inverted ? 180 : 0,
      ...pair,
      sockets: taps(ptHoles, 20.32, large, dx, h + dz),
    };
  }

  // LT1 has four counterbores, three pitches along travel and two across.
  const staggered = [-3 * h, -h, h, 3 * h];
  const ltHoles = [...grid(row, staggered), ...grid(staggered, row)];
  add(
    'LT1',
    '50 mm translation stage',
    metric ? [-44.4106, 17.81098, 154.6394] : [-9.4361, -7.493, 0],
    rectangle(2, 3, 'counterbores'),
    taps(ltHoles, 25.4, large, metric ? -0.127 : 0.00955),
  );

  // The slotted base plates retain all four table screws. Their upper
  // tapped pairs accept the corresponding MT1 and PT1 counterbores.
  function rectangle(wide, deep, kind = 'slots') {
    const width = +(wide * p).toFixed(2);
    const depth = +(deep * p).toFixed(2);
    return {
      pattern: pattern(
        grid(both(width / 2), both(depth / 2)),
        '4 ' + kind + ' · ' + width + ' × ' + depth + ' mm',
      ),
    };
  }
  // The original MVS bases have a fifth counterbore on one edge.
  const mvsSmall = [...grid(row, both(h)), ...grid(both(h), row)];
  for (const [code, origin, height, fifth, dx = 0, dz = 0] of [
    ['MVS005', metric ? [24.68775, 0.99354, 14.77393] : [30.5, -8, -17], 63, [0, p]],
    ['MVS010', [90.01121, 0, 95.06726], metric ? 99.5 : 100.16243, [p, 0]],
    [
      'MVS05',
      metric ? [39.10619, 19.52375, 73.10496] : [29.16538, 19.76474, 74.31221],
      metric ? 63.16229 : 63,
      null,
      0,
      0.1,
    ],
    [
      'MVS1',
      metric ? [30.5, 0, 30.5] : [-14.11165, 124.09053, 89.50592],
      99.5,
      null,
      metric ? 0.0001 : -0.0001,
    ],
  ]) {
    add(
      code,
      'Manual vertical translation stage',
      origin,
      fifth
        ? { pattern: pattern([...square(p), fifth], '5 counterbores') }
        : rectangle(2, 2, 'counterbores'),
      [...taps(thirteen, height, large, dx, dz), ...taps(mvsSmall, height, small, dx, dz)],
      code === 'MVS1' && !metric ? { rotateX: 180 } : undefined,
    );
  }

  // The rear slots sit one pitch behind the first column of platform taps.
  const jackRow = [0, -p, p, -2 * p, 2 * p];
  for (const [code, rear, bottom] of [
    ['MLJ050', -47.4, 0],
    ['MLJ150', -61.9, 0],
    ['MLJ250', -50, -0.15],
  ]) {
    add(
      code,
      'Motorized lab jack',
      [rear + 2 * p, bottom, 0],
      rectangle(4, 4),
      taps(grid(jackRow, jackRow), 65, large, p),
    );
  }

  // The slots run 6 mm along the travel axis on 75 mm centers. Center the
  // pattern so the inch pitch fits through five slots. Longer beds use M6.
  const ltsRow = [0, -p, p, 2 * p];
  for (const [code, origin, intervals, height, dz] of [
    ['LTS150', [-10, 0, 138], 1, metric ? 40.5 : 40.2, metric ? -12.59682 : -14.1],
    ['LTS150C', [-10, 0, 138], 1, 40.5, metric ? -12.59682 : -19.28439],
    ['LTS300', [-10, 0, 203], 2, 40.5, metric ? -10.18664 : -14.72014],
    ['LTS300C', [-10, 0, 203], 2, 40.5, metric ? -10.18664 : -14.72014],
    ['LTS450C', [414.67809, 353.33926, 314.63306], 3, 45.5, metric ? 212.3316 : 213.47508],
    ['LTS600C', [779.99947, 1091.13921, 1448.2801], 4, 45.5, metric ? 137.81417 : 139.80554],
  ]) {
    const spacing = intervals > 2 ? 75 : 3 * p;
    const slots = Array.from({ length: 2 * intervals + 1 }, (_, i) => (i - intervals) * spacing);
    add(
      code,
      'Motorized linear translation stage',
      origin,
      {
        pattern: {
          offsets: grid([0], slots),
          thread: intervals > 2 ? 'M6' : large,
          label: slots.length + ' bolts · ' + +spacing.toFixed(1) + ' mm apart',
        },
      },
      taps(grid(ltsRow, ltsRow), height, large, 0, dz),
    );
  }

  add(
    'MT401',
    'MT series base plate',
    metric ? [0.28594, -0.39619, -3.33299] : [-34.33466, 12.0279, 6.49508],
    rectangle(1, 3),
    taps(cross(h), 10.16, large),
  );
  add(
    'PT101',
    'PT series base plate',
    metric ? [7.3208, -14.25187, 2.71327] : [0, -4.572, 0],
    rectangle(4, 2),
    taps(grid([0], both(h)), 9.144, large),
    { rotationXYZ: [0, 90, 0] },
  );

  // CR1 has two curved slots. Use both ends of each, clear of the central hub.
  add('CR1', 'Continuous rotation stage', [-17.145, 0, -19.3548], rectangle(2, 1, 'bolts'), [
    ...taps([...cross(h), ...(metric ? ring(17.5, 8, 22.5) : [])], 25.4, small),
    ...taps(cross(5.6515), 25.4, '4-40'),
  ]);

  add('PR01', 'Precision rotation stage', [-16.49979, 9.53623, 0.93781], rectangle(3, 2), [
    ...taps(ring(p, 6, 90), 25.273, large),
    ...taps(square(15), 25.273, '4-40'),
    ...taps(metric ? ring(31.496, 10, 90) : [], 25.273, small),
  ]);

  const xyHeight = metric ? 24.892 : 25.4;
  const xyTaps = (points, type) =>
    taps(points, xyHeight, type, metric ? 0.58225 : 0.73864, metric ? 1.54745 : 0.86564);
  add('XYR1', 'XY translation and rotation stage', [0, 0, 0], rectangle(5, 3, 'clearance holes'), [
    ...xyTaps(
      [...square(p), ...cross(p), ...grid(both(3 * h), both(h)), ...grid(both(h), both(3 * h))],
      large,
    ),
    ...xyTaps(
      [...grid(both(p), both(h)), ...grid(both(h), both(p)), ...grid(both(25.4), both(38.1))],
      small,
    ),
    ...xyTaps([...square(15), ...cross(42.4264)], '4-40'),
  ]);

  // LX: the eight bearing fasteners beside the platform are not user taps.
  const lx = rectangle(2, 2, 'counterbores');
  const lxX = [...grid(row, [0]), ...square(h)];
  add(
    'LX10',
    '25 mm single-axis translation stage',
    [17.86588, -9.30698, -2.7581],
    lx,
    taps(lxX, 25.0006, large, 0.012, -0.012),
  );
  add(
    'LX20',
    '25 mm XY translation stage',
    [17.86588, -9.30698, -2.7581],
    lx,
    taps([...grid([0], row), ...square(h)], 38, large, -0.012),
  );
  // LXAH1/M omits the base in the supplied assembly.
  if (!metric)
    add(
      'LXAH1',
      '25 mm single-axis translation stage',
      [17.86588, -9.30698, -2.7581],
      lx,
      taps(lxX, 25.0006, large, -0.03772, 0.00343),
    );
  add('LX410V', '25 mm vacuum translation stage', [0, -10.033, 0], lx, taps(lxX, 25, large));

  // XR slots open outwards along X. Use one verified table position in each
  // of the four slots. The plate stays centered between the two rows.
  function xr(code, name, wide, deep, bottom, sockets) {
    add(code, name, [0, bottom, 0], rectangle(wide, deep), sockets);
  }
  for (const drive of ['C', 'P', 'X']) {
    const outer = 1.75 * p;
    xr(
      'XR25' + drive,
      '25 mm crossed-roller translation stage',
      4,
      2,
      drive === 'X' && metric ? -6.858 : -7.112,
      taps(
        [...thirteen, ...grid(both(3 * h), both(h)), ...grid(both(outer), both(p)), [-outer, 0]],
        drive === 'X' && metric ? 22.74602 : 23,
        large,
      ),
    );
    const edge = metric ? 35 : 34.925;
    xr(
      'XRN25' + drive,
      'Compact 25 mm crossed-roller translation stage',
      3,
      1,
      -7.112,
      taps(
        [
          ...grid(both(h), [0, -h, h]),
          ...grid(row, both(h / 2)),
          ...grid(both(edge), both(h)),
          [-edge, 0],
        ],
        23,
        large,
        drive === 'C' ? -0.0106 : drive === 'P' ? -0.019 : 0,
      ),
    );
    if (drive !== 'X')
      xr(
        'XR50' + drive,
        '50 mm crossed-roller translation stage',
        5,
        2,
        -7.112,
        taps(
          [
            ...thirteen,
            ...grid(both(3 * h), both(h)),
            ...grid(both(2 * p), both(p)),
            [-2 * p, 0],
            ...grid(both(metric ? 56.5 : 57.15), both(h)),
          ],
          23,
          large,
          drive === 'P' ? -0.0106 : 0,
        ),
      );
  }

  for (const compact of [true, false]) {
    const wide = compact ? 3 : 4;
    const deep = compact ? 1 : 2;
    const height = compact ? 23 : 22.99618;
    const radius = compact ? (metric ? 19 : 19.05) : p;
    xr(compact ? 'XRNR1' : 'XRR1', 'Crossed-roller rotation stage', wide, deep, -7.4746, [
      ...taps([...center, ...ring(radius, 8), ...ring(h, 4, 67.5)], height, large),
      ...taps(ring(22.86, 4, 67.5), height, small),
      ...taps(metric ? ring(compact ? 17.526 : 29.464, 4, 22.5) : [], height, small),
    ]);
    const level = compact ? 44 : 65;
    const r = compact ? h : p;
    xr(
      compact ? 'XRNV1' : 'XRV1',
      'Vertical translation stage',
      wide,
      deep,
      compact ? -25 : -3.83388,
      [
        ...taps([...center, ...grid([0, -r, r], both(r))], level, large),
        ...taps(
          metric
            ? compact
              ? grid(both(7.68289), both(15.75226))
              : grid(both(12.86049), both(26.36792))
            : [],
          level,
          small,
        ),
      ],
    );
  }

  for (const code of ['XRNG1', 'XRNG2', 'XRNG-K1']) {
    const dual = code === 'XRNG-K1';
    const height = dual ? 50 : 26;
    const dx = code === 'XRNG1' && !metric ? -0.0086 : 0;
    xr(code, 'Quick-connect goniometer', 3, 1, -12.5, [
      ...taps(dual ? seven : [...center, ...grid([0, -h, h], both(h))], height, large, dx),
      ...taps(dual ? grid([0], both(h)) : grid(both(h), [0]), height, small, dx),
    ]);
  }
}

// MT406/M mounts on the X pair on MT1/M. The two lines of keyway taps
// cross at four shared corners. MT406 has unsupported #6-32 taps instead.
const line = [4.191, 12.065, 19.9898, 27.813].flatMap(both);
const rails = both(19.9898);
stageMounts['MT406/M'] = {
  kind: 'stage',
  name: 'MT flexure accessory plate',
  origin: [-12.5, -5.3975, 0],
  pattern: {
    thread: 'M6',
    offsets: [
      [0, 0],
      [25, 0],
    ],
    label: '2 counterbores · 25 mm apart',
  },
  sockets: taps(
    [
      ...grid(rails, line),
      ...grid(
        line.filter((x) => !rails.includes(x)),
        rails,
      ),
    ],
    10.795,
    'M3',
    12.5,
  ),
};

// GNL plates also carry #6-32 or M2.5 taps, outside the supported thread set.
const gnlMetric = (inner, outer, side) => [
  ...cross(inner),
  ...cross(outer),
  ...grid(both(side), both(outer)),
  ...grid(both(outer), both(side)),
];
const gnlHoles = gnlMetric(5.969, 15.875, 11.43);
const gnlInch = [
  ...square(16.383),
  ...grid(both(11.43), both(5.969)),
  ...grid(both(5.969), both(11.43)),
];
for (const [size, bottom, height, motorBottom] of [
  [10, -5.08, 24.09996, -24.13],
  [18, -5.07729, 24.12729, -5.08],
  [20, -5.07729, 43.14725, -43.18],
]) {
  const dual = size === 20;
  const name = dual ? 'Dual-axis goniometer' : 'Single-axis goniometer';
  const motorHeight = dual ? 43.18 : 24.13;
  // The Z6 base runs along X even on GNL20. Its top has a wider M4 grid.
  stageMounts['GNL' + size + '/M-Z6'] = {
    kind: 'stage',
    name,
    origin: size === 10 ? [0, -5.08, 0] : [-0.0127, 0, 0],
    pattern: { offsets: grid(both(25), [0]), thread: 'M6', label: '2 slots · 50 mm apart' },
    sockets: taps(gnlMetric(6.2484, 16.002, 11.5062), motorHeight, 'M4'),
  };
  for (const drive of ['', '-Z8', '-Z9']) {
    for (const metric of [true, false]) {
      // GNL10-Z9 lacks the platform in CAD. GNL20-Z8 lists only ten #4 taps.
      if (!metric && ((size === 10 && drive === '-Z9') || (dual && drive === '-Z8'))) continue;
      const p = metric ? 25 : 25.4;
      stageMounts['GNL' + size + (metric ? '/M' : '') + drive] = {
        kind: 'stage',
        name,
        origin: [0, drive ? motorBottom : bottom, 0],
        pattern: {
          offsets: dual ? grid([0], both(p)) : grid(both(p), [0]),
          thread: metric ? 'M6' : '1/4-20',
          label: '2 slots · ' + 2 * p + ' mm apart',
        },
        sockets: taps(
          metric ? gnlHoles : gnlInch,
          drive ? motorHeight : height,
          metric ? 'M4' : '4-40',
        ),
      };
    }
  }
}
