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
  return pattern.offsets.map((point) => quarterTurn(point, turn));
}

export function quarterTurn([x, z], turn) {
  const quarter = (((turn / 90) % 4) + 4) % 4;
  for (let i = 0; i < quarter; i++) [x, z] = [z, -x];
  return [x || 0, z || 0];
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

  // MGS100 is the orthogonal MGS60 + MGS80 assembly (14105-D01 §2.1).
  // The MGS80 and MGS100 exports omit the two table fasteners in §4.2.2.
  for (const size of [60, 80, 100]) {
    const top = size === 60 ? 37 : size === 80 ? 46.99677 : 83.99677;
    const upper = size === 60;
    const carrying = size === 80;
    add(
      'MGS' + size,
      'Motorized goniometer',
      [0, upper ? 0 : -5, 0],
      upper
        ? {
            stackOn: 'MGS80/M',
            pattern: { offsets: square(17), thread: 'M6', label: '34 mm stacking square' },
            overhang: [0, -68],
            rest: 4.2,
            rotationXYZ: [0, 90, 0],
          }
        : { platformOnly: true },
      [
        ...taps(grid([0, -25, 25], [0, -25, 25]), top, large),
        ...taps(square(12.5), top, carrying ? '8-32' : small),
        ...taps(carrying || metric ? square(17) : [], top, carrying ? large : '8-32'),
      ],
    );
  }

  // The small goniometers sit on a post. GN2 turns its upper stage by 90°.
  for (const [code, origin, height] of [
    ['GN05', [1.49903, -5.1369, 0.97328], 17.73979],
    ['GN1', [3.34369, -4.95078, -0.12658], 17.75993],
    ['GN2', [3.34369, -4.95078, -0.12658], 30.41972],
  ]) {
    const points = metric
      ? [
          ...grid([0, -10.541, 10.541], both(5.715)),
          ...grid(code === 'GN1' ? [] : both(5.715), [0]),
        ]
      : grid(both(6.35), both(8.89));
    add(
      code,
      'Miniature goniometer',
      origin,
      { base: small },
      taps(code === 'GN2' ? points.map(([x, z]) => [z, x]) : points, height, tiny),
    );
  }

  add('XP10X', '10 mm miniature crossed-roller stage', [0, -13, 0], { clearance: true }, [
    ...taps(center, 13, large),
    ...taps(cross(h / 2), 13, small),
  ]);
  for (const code of ['DT12CTA', 'DT12CTAV'])
    add(code, 'DT12 top plate', [0, 0, 0], { clearance: true }, [
      ...taps(square(10), 5.5, small),
      ...taps(
        [...square(5.08), ...grid(both(5.08), both(9.08)), ...grid(both(9.08), both(5.08))],
        5.5,
        tiny,
      ),
    ]);

  // The two post taps on the base plate face opposite directions.
  for (const [code, origin] of [
    ['DT12B', metric ? [-157.24463, 6.68888, 64.36872] : [21.5, 3, 0]],
    ['DT12BV', [0, 3, -12.7]],
  ])
    add(code, 'DT12 base plate on post', origin, { base: small }, taps(center, 25.4, small), {
      rotateX: -90,
    });

  // Once the stage is fitted the base plate captures the countersunk screw.
  // The vacuum export includes its shank below the table surface.
  add(
    'DT12XY',
    '12.7 mm XY dovetail stage',
    metric ? [-15.22274, 18.85207, -16.03908] : [12.7, -12.7, 35.63578],
    { base: large, captive: true },
    taps(center, 35.63578, small),
    { rotateX: metric ? -90 : 90 },
  );
  add(
    'DT12XYV',
    '12.7 mm vacuum XY dovetail stage',
    [0, 0, 0],
    { base: large, captive: true },
    taps(center, 35.63789, small),
  );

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
  const lnrEnd = metric ? 100 : 101.65;
  add(
    'LNR50P1',
    'TravelMax table mounting plate',
    [15.07986 - lnrEnd, -5.26688, -50],
    lnrSlots(metric ? 175 : 177.8),
    taps(grid([0], both(38)), 12, large, 0, lnrEnd),
    { rotationXYZ: [0, -90, 0] },
  );

  const lnrS = [50.16422, -14.21734, -48.58023, metric ? 100 : 101.55];
  const lnrSE = metric ? [50, -12, -50, 99.9] : [56.69592, -8.50153, -55.91015, 101.55];
  for (const [code, [x, y, z, slotDistance]] of [
    ['LNR50S', lnrS],
    ['LNR50K1', lnrS],
    ['LNR50SE', lnrSE],
    ['LNR50SEK1', lnrSE],
    ...(metric ? [['LNR50SP100S', [19.26602, 9.44886, 143.51238, 99.9]]] : []),
  ]) {
    add(
      code,
      lnrName,
      [x, y, z - slotDistance],
      lnrSlots(metric ? 175 : 177.8),
      taps(lnrHoles, 37, large, 0, slotDistance),
    );
  }
  // Drawing 10982 specifies inch taps on the metric carriage grid.
  if (metric)
    stageMounts.LNR50SP100S = {
      ...stageMounts['LNR50SP100S/M'],
      sockets: taps(lnrHoles, 37, '1/4-20', 0, 99.9),
    };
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

  if (metric) {
    add(
      'LNR50V',
      lnrName,
      [-66.21429, 37.75148, 20.82081],
      lnrSlots(175),
      taps(lnrHoles, 35, large, 0, 82.10246),
      { rotationXYZ: [0, -90, 0] },
    );
    // The upper stage is transverse to the base. Use the plate position in the assembly.
    add(
      'LNR50SEK2',
      '50 mm XY TravelMax stage',
      [-134.33491, -48.35266, 5.53512],
      {
        pattern: pattern(
          [
            [0, 0],
            [175, -25],
            [175, 25],
          ],
          '3 slots · 175 mm apart',
        ),
      },
      taps(lnrHoles, 86, large, 100.1, 0.2),
    );
  }

  // The 76.2 mm counterbores run across X in CAD. On a 75 mm grid the
  // 0.6 mm shift at each end exceeds the 0.5 mm radial clearance of an
  // M6 socket head in the 11 mm recess. Keep the inch base on both carriages.
  const manualLnr = metric
    ? [
        ['LNR50', [1.75609, 11.36629, 52.99768]],
        ['LNR50MP20', [-87.11024, 19.73559, 94.20525]],
        ['LNR50MP40', [-46.35185, 3.24886, 83.89844]],
        ['LNR50MP100', [0.35781, -13.7679, 70.81133]],
        ['LNR50MP40S', [-52.72139, -4.62546, 92.60926]],
        ['LNR50MP100S', [45.69435, -7.44197, 42.59011]],
        ['LNR50MP20S', [-39.24463, 1.6106, 81.26109], 5.94],
        ['LNR50DE', [-42.19727, -66.3621, -27.91981], 0.5],
        ['LNR50DP20', [-12.08891, 10.8408, 60.66052], 0.5],
        ['LNR50DP20S', [-5.47955, -3.754, 67.0883], 0.5],
        ['LNR50DP40', [-30.35705, 9.1507, 71.44861], 0.5],
        ['LNR50DP40S', [4.19631, -11.3461, 67.14049], 0.5],
        ['LNR50DP100', [19.97452, -6.8985, 55.79289], 0.5],
        ['LNR50DP100S', [33.15526, -29.7701, 64.37619], 0.5],
      ]
    : [];
  manualLnr.push(
    ['LNR50M', [0, 0, 0]],
    ['LNR50D', [15.88817, 47.75148, 20.82081], 0.5],
    ['LNR50DD', metric ? [15.88817, 47.75148, 20.82081] : [12.86035, 47.6856, 19.30711]],
  );
  for (const [code, origin, rest] of manualLnr)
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
        ...(rest && { overhang: [-60, 0], rest }),
      },
      taps(lnrHoles, 25, large),
      code === 'LNR50DE' ? {} : { rotationXYZ: [0, 90, 0] },
    );

  const five = [...row, ...both(2 * p)];
  const staggered = [-3 * h, -h, h, 3 * h];
  const rotor = metric ? [21.9097, 19.75386] : [29.08323, -4.94125];
  add(
    'NR360S',
    'NanoRotator',
    metric ? [1.47275, -10.3, 0.75] : [0, 0, 0.75],
    {
      pattern: pattern(grid(both(p), both(2 * p)), '4 × ' + large),
      overhang: [75, 0],
      rest: 8,
    },
    taps(
      [0, 90, 180, 270].map((turn) => quarterTurn(rotor, turn)),
      metric ? 33.5 : 34.15,
      small,
    ),
  );

  const rear = metric ? -32.5 : -33.1;
  const inner = staggered.map((v) => v / 2);
  const outerTaps = [
    ...grid(both(28.97778), both(7.76457)),
    ...grid(both(7.76457), both(28.97778)),
  ];
  add(
    'PRMTZ8',
    'Motorized precision rotation stage',
    [-182.07776, -22.13168, 61.449],
    {
      pattern: pattern([...grid([rear], both(p)), [rear + 3 * p, 0]], '3 × ' + large),
      overhang: [145, 0],
      rest: metric ? 2 : 2.15,
    },
    [
      ...taps([...center, ...cross(h)], 25, large),
      ...taps(grid(inner, inner), 25, small),
      ...taps(metric ? outerTaps : [], 25, small),
    ],
  );
  const halfPitchRow = [0, -h, h, -p, p];
  add(
    'KVS30',
    'Motorized vertical stage',
    [-13, 0, 19.6],
    { pattern: { spacing: 100.8, clearance: 7.8 } },
    [...taps(grid(five, five), 127.5, large), ...taps(grid(staggered, staggered), 127.5, small)],
  );

  // The center of each GNM platform is a dowel hole.
  if (metric) {
    add(
      'GNM2',
      '70 mm motorized goniometer',
      [0, -120, 0],
      rectangle(4, 4, 'counterbores'),
      taps([...grid(staggered, staggered), ...grid(both(p), both(3 * h))], 50, large),
    );
    add(
      'GNM3',
      '120 mm motorized goniometer',
      [0, -190, 0],
      rectangle(5, 5, 'counterbores'),
      taps([...grid(five, five).filter(([x, z]) => x || z), ...square(3 * h)], 70, large),
    );
  }

  add(
    'MTRS',
    'Motorized tilt and rotation stage',
    [0, -40.85, 0],
    {
      pattern: pattern(
        [
          [-2 * p, -2 * p],
          [2 * p, 2 * p],
        ],
        '2 diagonal slots',
      ),
    },
    [
      ...taps(
        [
          ...grid(halfPitchRow, halfPitchRow),
          ...grid(both(3 * h), [0, -h, h]),
          ...grid(both(h), both(3 * h)),
        ],
        57.0841,
        large,
      ),
      ...taps(square(5.3), 57.0841, 'M3'),
    ],
  );
  add(
    'SL20',
    'Articulating ball stage',
    metric ? [3.2166, -5.32905, -1.18303] : [1.87069, -9.85466, 2.60182],
    rectangle(3, 3, 'counterbores'),
    taps(grid(halfPitchRow, halfPitchRow), 95.76164, large),
  );
  add(
    'HDR50',
    'Heavy-duty rotation stage',
    [0, -5.3, 0],
    rectangle(2, 4, 'counterbores'),
    taps(square(20.85965), 43.95, small),
  );

  // DDSM carriages are not all exported at mid travel.
  for (const [code, origin, spacing, dz] of [
    ['DDSM50', [44.48007, 32.79579, 45.0846], 5 * p, metric ? -25 : -8.74595],
    ['DDSM100', metric ? [-9.88757, -12.67424, 5.23702] : [44.48007, 32.79579, 70.0846], 7 * p, 0],
  ])
    add(
      code,
      'Compact direct drive stage',
      origin,
      {
        pattern: pattern(
          grid([0], both(spacing / 2)),
          '2 slots · ' + +spacing.toFixed(1) + ' mm apart',
        ),
      },
      [
        ...taps(grid([0, -p], row), 35, large, 0, dz),
        ...taps([...grid([0, -p], both(h)), ...grid(both(h), row)], 35, small, 0, dz),
      ],
    );
  add('DDS220', '220 mm direct drive stage', [-0.18828, -24.07042, 5.35557], rectangle(2, 14), [
    ...taps([...center, ...cross(p)], 44, large),
    ...taps(square(37.5), 44, small),
    ...taps(grid(both(37.5), both(8)), 44, tiny),
  ]);

  for (const [code, steps, dx, dz, edge] of [
    ['DDS050', 5, metric ? 25 : 24.06808, -0.002, 151.5],
    ['DDS100', 7, 50, 0, 177.5],
  ]) {
    const spacing = +(steps * p).toFixed(2);
    add(
      code,
      'Compact direct drive stage',
      [0, 0, 0],
      {
        pattern: pattern(grid(both(spacing / 2), [0]), '2 slots · ' + spacing + ' mm apart'),
        overhang: [edge, 0],
        rest: 1.58,
      },
      [
        ...taps(grid(row, [0, p]), 35, large, dx, dz),
        ...taps([...grid(row, both(h)), ...grid(both(h), [0, p])], 35, small, dx, dz),
      ],
    );
  }

  // ETN010992-D02 §3.4.4 specifies the outer four fasteners. The center pads sit higher.
  for (const [travel, steps, edge, rest] of [
    [300, 19, 309, 4.25],
    [600, 31, 458, 6.73],
    [800, 21, 558, 6.73],
  ])
    add(
      'DDS' + travel,
      'Direct drive linear stage',
      [0, 0, 0],
      {
        ...rectangle(steps, 4, travel === 300 ? 'slots' : 'counterbores'),
        overhang: [edge, 0],
        rest,
      },
      [
        ...taps(grid(five, five), 50, large, travel / 2),
        ...taps(grid(staggered, staggered), 50, small, travel / 2),
      ],
    );

  const xyGrid = Array.from({ length: 11 }, (_, i) => (i - 5) * p);
  add(
    'M150XY',
    '150 mm XY stage',
    [0, 0, 0],
    { ...rectangle(8, 10), overhang: [0, 186], rest: 4.48 },
    taps(
      grid(xyGrid, xyGrid).filter(([x, z]) => Math.abs(x) !== p || Math.abs(z) !== 5 * p),
      70.1,
      large,
    ),
  );

  if (!metric)
    add(
      'DDR100',
      'Continuous rotation stage',
      [0, 0.1, 0],
      { ...rectangle(4, 4), overhang: [0, -211], rest: 3.341 },
      [...taps(square(p), 39.9, large), ...taps([...cross(29.7), ...cross(38.18)], 39.9, small)],
    );

  // The -E beds have complete rows of circular counterbores. The carriage
  // positions vary between exports, even with the same travel.
  for (const [code, origin, count, dx] of [
    ['DDS300-E', [-525.10165, 37.9392, 72.38431], 4, metric ? -11.7747 : -11.1427],
    ['DDS600-E', [-48.32623, 43.98926, -23.10815], 6, metric ? -82.9124 : -63.0716],
  ]) {
    const xs = Array.from({ length: count }, (_, i) => (2 * i - count + 1) * 2 * p);
    add(
      code,
      'Direct drive linear stage',
      origin,
      { pattern: pattern(grid(xs, both(2 * p)), 2 * count + ' counterbores') },
      [
        ...taps(grid(five, five), 50, large, dx),
        ...taps(grid(staggered, staggered), 50, small, dx),
      ],
    );
  }

  // The four outer counterbores on DDSA04 end above the seating plane.
  const keys = [-37.5, -12.5, 12.5, 37.5];
  const keyway = [...grid(keys, both(20)), ...grid(both(20), keys)];
  const ddsCross = [...center, ...cross(p)];
  for (const [code, origin, height] of [
    ['DDSA02', metric ? [0, 0, 8] : [-27.83622, 30.22891, -1.84828], 8],
    ['DDSA03', [0, 0, 18.5], 18.5],
  ])
    add(
      code,
      'DDS220 grooved adapter plate',
      origin,
      { pattern: pattern(ddsCross, '5 counterbores') },
      [
        ...taps(
          [
            ...square(h),
            ...square(p),
            ...grid(both(h), both(3 * h)),
            ...grid(both(3 * h), both(h)),
          ],
          height,
          large,
        ),
        ...taps(!metric && code === 'DDSA02' ? [] : keyway, height, tiny),
      ],
      { rotateX: 90 },
    );
  if (!metric) {
    const holes = [
      [-11.5, -11.5],
      [-11.5, 38.5],
      [-37, -37],
      [-37, 13.4],
      [-37, 38.6],
      [-49.6, -49.6],
      [-49.6, 26],
      [-49.6, 51.2],
      [13.4, -37],
      [26, -49.6],
      [38.5, -11.5],
      [51.2, -49.6],
    ];
    add(
      'DDS220P1',
      'DDS220 flexure adapter',
      [1, 1, 0],
      { pattern: pattern(ddsCross, '5 countersunk screws') },
      taps(
        holes.map(([x, y]) => [x - 1, 1 - y]),
        6,
        large,
      ),
      { rotateX: -90 },
    );
  }
  add(
    'DDSA04',
    'DDS optical height adapter',
    metric ? [-3.84789, 2.79898, 6.43803] : [-3.33402, 8.80533, 8.27711],
    { pattern: pattern(ddsCross, '5 counterbores') },
    [
      ...taps([...square(p), ...grid(both(2 * p), row), ...grid(row, both(2 * p))], 12.5, large),
      ...taps(grid(staggered, staggered), 12.5, small),
      ...taps(keyway, 12.5, tiny),
    ],
    { rotateX: 90 },
  );

  if (metric)
    add(
      'NR360SP5',
      'Rotation stage adapter plate',
      [40.7201, 7.41636, 37.52138],
      rectangle(2, 2, 'counterbores'),
      taps(grid(both(50.5), both(25.25)), 10, large),
      { rotateX: -90 },
    );

  const railHoles = [-22.5, -7.5, 7.5, 22.5];
  add(
    'MTSX625',
    'MTS stage height adapter',
    [-45.35125, -0.48446, 41.01037],
    { clearance: true },
    [
      ...taps([...cross(17), ...square(17)], 33.5, small),
      ...taps(
        metric ? [...grid(railHoles, both(20)), ...grid(both(20), railHoles)] : [],
        33.5,
        tiny,
      ),
    ],
    { rotateX: 90 },
  );
  if (metric) stageMounts['MTSX625/M~2'] = stageMounts['MTSX625/M'];

  // MTS25X and MTS50X include a slotted foot. Their metric exports
  // retain the same 6.35 mm carriage grid as the imperial versions.
  const mtsTaps = [
    ...square(19.05),
    ...grid(both(19.05), [0]),
    ...grid(both(12.7), [-12.7, -6.35, 6.35, 12.7]),
  ];
  for (const [code, origin, height, dx, dz] of [
    ['MTS25X', [-0.69205, -2.93248, -1.03946], 29, -38.74807, 0],
    ['MTS50X', [-0.15645, -10.81112, 4.03055], 28.997, -26.24808, 0],
    ['MTS25XY', [-15.97891, -28.58073, -26.74483], 48, -38.74807, -4.05193],
    ...(!metric ? [['MTS50XY', [18.27648, 0, 21.5], 47.994, -40, 10.2]] : []),
  ]) {
    const points = code.endsWith('Y') ? mtsTaps.map(([x, z]) => [z, x]) : mtsTaps;
    if (code === 'MTS50XY') points.push(...grid(both(12.7), both(6.35)));
    add(
      code,
      'Compact motorized translation stage',
      origin,
      rectangle(code.startsWith('MTS25') ? 6 : 7, 1, 'bolts'),
      [...taps(center, height, small, dx, dz), ...taps(points, height, tiny, dx, dz)],
    );
    if (code === 'MTS25X' || (metric && code === 'MTS50X'))
      stageMounts[code + suffix + '~2'] = stageMounts[code + suffix];
  }

  // The fixed lug is 63 mm from the rotation axis. Only the four M3
  // adapter holes rotate with the annulus.
  for (const code of ['ELL21', 'ELL21K'])
    add(
      code,
      'SM2 rotation mount',
      [63, 0, 0],
      {
        pattern: pattern(
          grid([0], both(1.5 * p)),
          '2 clearance holes · ' + (3 * p).toFixed(1) + ' mm apart',
        ),
      },
      taps(ring(31.113, 4, 15), 16.9, 'M3', -63),
    );

  // Both brackets are present on the K bundle. The 37 taps occupy seven
  // staggered rows on a triangular lattice with a 6.35 mm pitch.
  const ellGrid = Array.from({ length: 7 }, (_, i) => {
    const n = 7 - Math.abs(i - 3);
    return Array.from({ length: n }, (_, j) => [
      (j - (n - 1) / 2) * 6.35,
      (i - 3) * Math.sqrt(3) * 3.175,
    ]);
  }).flat();
  add(
    'ELL18K',
    'Motorized rotation stage with brackets',
    [30.05565, 7.8894, -19.13824],
    rectangle(3, 1, 'bolts'),
    taps(ellGrid, 21.50032, small),
  );

  const lxRail = both(18.542);
  const lxSide = [...both(7.493), ...both(22.479)];
  add(
    'LXP1',
    'Grooved LX adapter plate',
    metric ? [-25.2499, -15.06156, 20.79561] : [-61.61601, -9.56278, 36.24972],
    {
      pattern: pattern(
        [
          [-h, -h],
          [h, h],
        ],
        '2 diagonal counterbores',
      ),
    },
    [
      ...taps(
        [
          ...square(18.542),
          ...grid(lxRail, [0]),
          ...grid([0], lxRail),
          ...[19.20935, ...(metric ? [12.39275, 26.591] : [])].flatMap((x) => [
            [x, -12.39275],
            [-x, 12.39275],
          ]),
        ],
        8.128,
        small,
      ),
      ...taps(
        metric
          ? [...square(26.1493), ...grid(lxSide, both(20.0025)), ...grid(both(20.0025), lxSide)]
          : [],
        8.128,
        tiny,
      ),
    ],
  );

  add(
    'MVSNB',
    'Vertical stage height spacer',
    [-37.5, 0, 13.5],
    {
      pattern: pattern(
        [
          [-2 * p, 0],
          [p, p],
        ],
        '2 perpendicular slots',
      ),
    },
    taps(grid(row, [0]), 43, large),
  );
  add(
    'MVSN1',
    '13 mm motorized vertical stage',
    [31.2, 0, 12.25],
    { pattern: pattern(grid(both(p), [0]), '2 slots') },
    taps(metric ? grid(both(20), both(7.5)) : square(9.95), 61.5, tiny),
  );

  // M30XY's imperial mesh has no bore metadata. The drawing and circular
  // openings at the two faces give the same grids as M30X.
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
  const ttrAngle = metric ? Math.atan2(2.24637, 12.2965) : 0;
  const cos = Math.cos(ttrAngle),
    sin = Math.sin(ttrAngle);
  const ttrTaps = grid(halfPitchRow, halfPitchRow)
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
    ['A', metric ? [7.3303, -3.50922, -20.09518] : mtBase, -0.00955, 0, 20.574],
    ['B', metric ? [7.27949, -3.50922, -20.09518] : mtBase, -0.00955, 0, 20.574],
    ['-Z8', metric ? mtMetric : mtBase, metric ? -0.00955 : -0.127, 0, metric ? 20.574 : 20.32],
    ['-Z9', metric ? mtMetric : mtBase, metric ? -0.00955 : -0.127, 0, 20.574],
  ]) {
    const code = variantCode('MT1', variant);
    stageMounts[code] = {
      kind: 'stage',
      name: '12.7 mm translation stage',
      origin,
      rotationXYZ: [0, 0, 90],
      ...pair,
      ...(code === 'MT1A/M' && { overhang: [-30, 0], rest: 0.211 }),
      sockets: taps(seven, height, large, dx, h + dz),
    };
  }

  // MT1-Z7 has inch base clearances. The drawing specifies 1/4-20 taps,
  // and the STEP carriage has 12.4968 mm half-spacing.
  if (!metric) {
    add(
      'MT1-Z6',
      '12.7 mm translation stage',
      [-35.15406, 3.557, 85.68452],
      { ...pair, overhang: [30, 0], rest: 0.788 },
      taps(seven, 20.574, large, -0.127, h),
    );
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
  const ltHoles = [...grid(row, staggered), ...grid(staggered, row)];
  add(
    'LT1',
    '50 mm translation stage',
    metric ? [-44.4106, 17.81098, 154.6394] : [-9.4361, -7.493, 0],
    rectangle(2, 3, 'counterbores'),
    taps(ltHoles, 25.4, large, metric ? -0.127 : 0.00955),
  );

  for (const [size, x, z, n] of [
    [6, metric ? -27.51381 : -26.11381, metric ? -75 : -73.8, 4],
    [12, metric ? 47.48619 : 50.08619, metric ? 0 : 2.4, 7],
  ]) {
    const line = Array.from({ length: size }, (_, i) => (i - (size - 1) / 2) * p);
    const code = size === 6 ? '0606' : '1212';
    add(
      'TBB' + code,
      'Large-area translation stage',
      [x, 72.16744, z],
      rectangle(size + 1, n, 'counterbores'),
      taps(grid(line, line), 12.7, large),
    );
    add(
      'TBBA' + (metric ? (size === 6 ? '1515' : '3030') : code),
      'Two-axis adapter plate',
      metric ? [size === 6 ? 60 : 100, 0, -10] : size === 6 ? [60.5, 0, -32] : [101.6, 0, -32.7],
      { pattern: pattern(grid(both((size === 6 ? 3 : 7) * h), [0]), '2 counterbores') },
      taps(grid(both(n * h), [metric ? -p : p]), 7.35, large),
    );
  }
  if (metric) {
    stageMounts['TBB3030/M'] = stageMounts['TBB1212/M'];
    stageMounts['TBB1515/M'] = stageMounts['TBB0606/M'];
  }
  if (!metric)
    add(
      'LT101',
      'LT stage base plate',
      [-26.81706, 8.667, 3.94867],
      rectangle(2, 5),
      taps(grid(both(3 * h), both(p)), 12.7, large),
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

  add(
    'L200',
    'Miniature lab jack',
    metric ? [3.33474, -13.19431, -3.98164] : [0.877, -47.7147, 9.3038],
    {
      pattern: pattern(
        grid(both(3 * h), [0]),
        '2 counterbores · ' + +(3 * p).toFixed(1) + ' mm apart',
      ),
    },
    [
      ...taps([...grid([0], row), ...grid(both(p), both(h))], 21.336, large),
      ...taps(square(h), 21.336, small),
      ...taps(
        [...grid(both(h), row), ...grid([0, -3 * h, 3 * h], both(h)), ...grid(both(p), row)],
        21.336,
        tiny,
      ),
    ],
  );
  // The supplied PM4 clamping arm occupies the tap at +Z.
  add(
    'LJ750',
    'Compact lab jack',
    [-7.90272, -14.98145, metric ? 2.95912 : -11.01088],
    rectangle(2, 2),
    [
      ...taps(grid(both(12.7), both(19.05)), 50.546, large),
      ...taps(
        [...center, [-25.4, 0], [25.4, 0], [0, -25.4], ...(metric ? square(19.05) : [])],
        50.546,
        small,
      ),
    ],
  );
  // Each L1200 edge has a different pair of slot rows. Choose one common
  // half-pitch offset to seat a screw in every slot.
  const far = both(5 * p),
    outside = [...both(9 * h), ...both(11 * h)];
  const rim = [...both(p), ...both(2 * p), ...both(3 * p)];
  add(
    'L1200',
    'Large-area lab jack',
    [0, -63.5, 0],
    {
      pattern: pattern(
        [...grid(outside, [h]), ...grid(both(3 * h), outside)],
        '12 perimeter slots',
      ),
    },
    taps(
      [
        ...center,
        ...square(p),
        ...square(2 * p),
        ...square(3 * p),
        ...square(5 * p),
        ...cross(3 * p),
        ...grid(rim, far),
        ...grid(far, rim),
      ],
      127,
      large,
    ),
  );

  const jackTaps = [...grid(five, row), ...grid(both(3 * p), both(p))];
  // The two end slots span one pitch. Use the same end of both to put
  // all four bolts on the table grid. The motorized jack is turned 90°.
  const jackPattern = {
    pattern: pattern([...grid(both(3 * p), [h]), ...grid([0], both(3 * h))], '4 perimeter slots'),
  };
  add(
    'L490',
    'Manual lab jack',
    [-47.1343, 13.25903, metric ? 0 : 9.73812],
    jackPattern,
    taps(jackTaps, 83.312, large),
  );
  add(
    'L490MZ',
    'Motorized lab jack',
    [-371.11037, 160.52647, -82.58714],
    jackPattern,
    taps(jackTaps, 110.5, large),
    { rotationXYZ: [0, 90, 0] },
  );

  for (const [code, rear, bottom] of [
    ['MLJ050', -47.4, 0],
    ['MLJ150', -61.9, 0],
    ['MLJ250', -50, -0.15],
  ]) {
    // The two rear slots of MLJ050/M end at different depths.
    const dz = metric && code === 'MLJ050' ? -0.25 : 0;
    add(
      code,
      'Motorized lab jack',
      [rear + 2 * p, bottom, dz],
      rectangle(4, 4),
      taps(grid(five, five), 65, large, p, -dz),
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
    const metricBase = metric || intervals > 2;
    const spacing = metricBase ? 75 : 3 * p;
    const slots = Array.from({ length: 2 * intervals + 1 }, (_, i) => (i - intervals) * spacing);
    add(
      code,
      'Motorized linear translation stage',
      origin,
      {
        pattern: {
          offsets: grid([0], slots),
          thread: metricBase ? 'M6' : large,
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

  add('CR1', 'Continuous rotation stage', [-17.145, 0, -19.3548], rectangle(2, 1, 'bolts'), [
    ...taps([...cross(h), ...(metric ? ring(17.5, 8, 22.5) : [])], 25.4, small),
    ...taps(cross(5.6515), 25.4, '4-40'),
  ]);

  add('PR01', 'Precision rotation stage', [-16.49979, 9.53623, 0.93781], rectangle(3, 2), [
    ...taps(ring(p, 6, 90), 25.273, large),
    ...taps(square(15), 25.273, '4-40'),
    ...taps(metric ? ring(31.496, 10, 90) : [], 25.273, small),
  ]);

  if (!metric) {
    for (const [code, origin, height] of [
      ['CR1-Z6', [-3.45033, -7.47608, 3.44855], 25.908],
      ['CR1-Z7', [0, -5.08, 0], 25.4],
    ])
      add(code, 'Motorized continuous rotation stage', origin, rectangle(1, 2, 'bolts'), [
        ...taps(cross(12.7), height, small),
        ...taps(cross(5.6769), height, tiny),
      ]);
    stageMounts['CR1-Z6E'] = stageMounts['CR1-Z6'];
    stageMounts['CR1-Z7K'] = stageMounts['CR1-Z7'];
  }

  const outerXY = both(1.75 * p);
  add(
    'XYT1',
    'XY translation stage with 1″ bore',
    [-43.83032, -8.06573, metric ? 7.69939 : 7.69934],
    rectangle(5, 3, 'bolts'),
    [
      ...taps(
        [
          ...grid(outerXY, [0, ...outerXY, ...both(1.5 * h)]),
          ...grid(row, outerXY),
          ...grid(both(h), both(p)),
          ...grid(both(p), both(h)),
        ],
        25.4,
        large,
      ),
      ...taps(
        [...cross(1.25 * p), ...grid([...both(h), ...both(3 * h)], both(3 * h))],
        25.4,
        small,
      ),
      ...taps([...square(15), ...square(30)], 25.4, '4-40'),
    ],
  );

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

  // The 25 mm XY assemblies clock the two plates differently. Keep the
  // slots in the frame of the lower plate and turn only the upper tap grid.
  for (const code of ['XR25P', 'XR50P', 'XRN25P'])
    stageMounts[code + suffix + '~2'] = stageMounts[code + suffix];
  for (const variant of ['', '~2']) {
    const normal = stageMounts['XR25P' + suffix];
    stageMounts['XR25P-K1' + suffix + variant] = {
      ...normal,
      name: '25 mm crossed-roller XY stage',
      ...rectangle(2, 4),
      sockets: normal.sockets.map((s) => ({ ...s, y: 44 })),
    };
    const compact = stageMounts['XRN25P' + suffix];
    const dz = !metric && variant ? -0.05939 : -0.01906;
    stageMounts['XRN25P-K1' + suffix + variant] = {
      ...compact,
      name: 'Compact 25 mm crossed-roller XY stage',
      sockets: taps(
        compact.sockets.map(({ x, z }) => [z, x + 0.019]),
        44,
        large,
        -0.01886,
        dz,
      ),
    };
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
  // The inch Z6 stages share the transverse slots. GNL18-Z6 has only
  // eight of the twelve 4-40 holes in its platform.
  stageMounts['GNL' + size + '-Z6'] = {
    kind: 'stage',
    name,
    origin: [0, size === 10 ? -5.08 : 0, 0],
    pattern: {
      offsets: grid(both(25.4), [0]),
      thread: '1/4-20',
      label: '2 slots · 50.8 mm apart',
    },
    sockets: taps(size === 18 ? gnlInch.slice(0, 8) : gnlInch, motorHeight, '4-40'),
  };
  for (const drive of ['', '-Z8', '-Z9']) {
    for (const metric of [true, false]) {
      // For GNL20-Z8 use the four corner taps identified in detail A.
      const code = 'GNL' + size + (metric ? '/M' : '') + drive;
      const p = metric ? 25 : 25.4;
      stageMounts[code] = {
        kind: 'stage',
        name,
        origin: [0, drive ? motorBottom : bottom, 0],
        pattern: {
          offsets: dual ? grid([0], both(p)) : grid(both(p), [0]),
          thread: metric ? 'M6' : '1/4-20',
          label: '2 slots · ' + 2 * p + ' mm apart',
        },
        sockets: taps(
          metric ? gnlHoles : code === 'GNL20-Z8' ? square(16.383) : gnlInch,
          drive ? motorHeight : height,
          metric ? 'M4' : '4-40',
        ),
      };
    }
  }
}

// These carriages have a pair of Ø3 × 5 mm locating holes across the center tap.
for (const code of [
  'LNR502',
  'LNR502E',
  'LNR50S',
  'LNR50K1',
  'LNR50SE',
  'LNR50SEK1',
  'LNR50M',
  'LNR50D',
  'LNR50DD',
])
  stageMounts[code + '/M'].dowelSpacing = 63.5;

// T25X-E has a slightly clocked carriage. Keep its measured 4-40 positions.
stageMounts['T25X-E'] = {
  kind: 'stage',
  name: '25 mm translation stage',
  origin: [5.7214, -66.87724, -2.06498],
  pattern: {
    thread: '1/4-20',
    offsets: grid(both(38.1), both(12.7)),
    label: '4 screws in two slots',
  },
  sockets: [
    ...taps(center, 29.591, '8-32', -1.328265),
    ...taps(
      [
        [-7.59598, 12.74081],
        [-20.25463, 19.17283],
        [-20.37786, 0.12323],
        [-20.5011, -18.92637],
        [-7.76028, -12.65866],
        [-13.94584, 12.78189],
        [-13.98692, 6.43202],
        [-14.06907, -6.26772],
        [-14.11015, -12.61758],
        [4.93945, -12.74081],
        [5.10376, 12.65865],
        [11.28932, -12.78189],
        [11.33039, -6.43202],
        [11.41255, 6.26771],
        [11.45363, 12.61758],
        [17.59811, -19.17284],
        [17.84457, 18.92637],
        [-1.45149, -19.0496],
        [-1.20503, 19.0496],
      ],
      29.591,
      '4-40',
    ),
  ],
};
