// Mechanical mounting datums only. These parts have locking, adjustment or
// rod holes that can look just like a post tap in STEP. Use the drawing's
// post face and thread, even when the model omits the tap or its lead-in.
export const postMounts = {};

function mount(code, name, origin, height, rotateX) {
  const metric = code.endsWith('/M');
  const base = metric ? 'M4' : '8-32';
  postMounts[code] = {
    kind: 'mount',
    name,
    base,
    origin,
    rotateX,
    sockets: height ? [{ x: 0, y: height, z: 0, type: base, label: 'Opposite tap' }] : [],
  };
}

mount('GH1', 'GRIN lens holder', [5.52149, -7.10601, 2.69155]);
postMounts.GH1.inferredThread = true;

postMounts.NFM1 = {
  kind: 'mount',
  name: 'Nikon F-mount adapter',
  origin: [-21.30361, -36.52451, -12.82014],
  base: '8-32',
  sockets: [{ x: 0, y: 82.55, z: 0, type: 'M4', label: 'Marked end' }],
};

for (const suffix of ['', '/M']) {
  // A centered tap on the bottom edge. The X bores lock cage rods.
  for (const code of [
    'CP01',
    'CP02',
    'CP02T',
    'CP03',
    'CP06F',
    'CP14',
    'CP31',
    'CP32',
    'CP33T',
    'CP35',
    'CP37',
    'CP1M06',
    'CP1M08',
    'CP1M09',
    'CP1M10',
    'CP1M12',
    'CP1TM08',
    'CP1TM12',
  ])
    mount(code + suffix, '30 mm cage plate', [0, -20.32, 0]);
  mount('CP06' + suffix, '30 mm cage plate', [0, -20.32, -4.445]);
  mount('CP13' + suffix, '30 mm cage plate', [4.40285, -38.743, 10.19297]);
  // The LCP adapter's contact face is recessed between the two arms.
  mount('LCP02' + suffix, '30 to 60 mm cage adapter', [0, -20.32, 0]);
  mount(
    'LCP33' + suffix,
    '30 to 60 mm cage adapter',
    suffix ? [17.57624, 17.3327, 58.28866] : [26.69669, 23.32857, 49.40242],
  );
  mount('LCP10' + suffix, '60 mm cage plate', [3.96752, -29.41571, -6.26795]);
  for (const code of ['CP42', 'LCP31', 'LCP34', 'LCP34T', 'LCP35'])
    mount(code + suffix, 'Cage plate');

  // Both halves of these removable-segment plates have post taps.
  for (const code of ['CP45', 'CP45T', 'CP09T'])
    mount(code + suffix, 'Removable segment cage plate', undefined, 40.64);
  for (const code of ['LCP07', 'LCP07T', 'LCP45', 'LCP45T'])
    mount(code + suffix, 'Removable segment cage plate', undefined, 71.12);

  for (const code of ['FMP05', 'FMP1', 'FMP2', 'FMP3', 'FMP05V', 'FMP1V', 'FMP2V']) {
    mount(code + suffix, 'Fixed mirror mount');
    if (['FMP05', 'FMP1', 'FMP2'].includes(code))
      postMounts[code + suffix + '-P5'] = postMounts[code + suffix];
  }
  for (const code of ['CFS1', 'CFS1ND'])
    mount(code + suffix, 'Sliding filter mount', [0, -25.4, 2.667]);

  mount('CXYZ05' + suffix, 'XYZ translation mount', [11.83445, 7.46966, -26.87463]);
  mount('CXYZ05A' + suffix, 'XYZ translation mount', [11.83445, 4.92966, -26.88733]);
  for (const code of ['CXYZ1', 'CXYZ1A']) {
    mount(code + suffix, 'XYZ translation mount', [-21.27086, -41.62587, 8.97703]);
    postMounts[code + suffix].base = suffix ? 'M6' : '1/4-20';
  }

  // The flat mounting pad is on +Z in the RSP1/2 models. The opposite
  // bore takes a locking screw. PRM1 has an adjuster below its seat.
  mount('RSP1' + suffix, 'Rotation mount', [0, -0.508, 27.73172], undefined, 90);
  mount('RSP2' + suffix, 'Rotation mount', [0, -0.508, 41.4025], undefined, 90);
  mount('RSP2C' + suffix, 'Rotation mount', [0, -1.143, 41.402], undefined, 90);
  for (const code of ['RSP1C', 'RSP1D']) mount(code + suffix, 'Rotation mount', [0, -27.73172, 0]);
  mount('RSP2D' + suffix, 'Rotation mount', [0, -41.402, -1.143]);
  mount('PRM05' + suffix, 'Precision rotation mount', [0, -15.367, 5.08]);
  mount('PRM2' + suffix, 'Precision rotation mount');
}
for (const code of ['CP1TM06', 'CP1TM10']) mount(code, '30 mm cage plate', [0, -20.32, 0]);
mount('CP09', 'Removable segment cage plate', undefined, 40.64);
mount('CP09/M', 'Removable segment cage plate');
mount('LCP06', '60 mm cage plate');
mount('PRM1', 'Precision rotation mount', [-1.35026, -1.09533, 31.45], undefined, 90);
mount('PRM1/M', 'Precision rotation mount', [81.22185, -62.23, -9.017]);

// Cube accessories have a separate central post tap on the outer face.
mount('B1C', 'Cage cube cover', [0, 0, -2.794], undefined, -90);
mount('LB4C', 'Kinematic cube platform', [0, -19.558, 0]);
mount('CM1-4E', 'Glue-in cage cube', [0, -4.826, 0]);
for (const suffix of ['', '/M']) {
  mount('B3C' + suffix, 'Fixed cube platform', [0, -8.89, 0]);
  // The actuator tips project past the post seat on the fixed -X face.
  mount('B4C' + suffix, 'Kinematic cube platform', [0, 0, 0]);
  postMounts['B4C' + suffix].rotationXYZ = [0, 0, 90];
  mount(
    'LB3C' + suffix,
    'Fixed cube platform',
    suffix ? [0, 0, 0] : [29.97595, 44.17802, 44.54255],
    undefined,
    -90,
  );
  mount('BP209CSA' + suffix, 'Beam profiler adapter', [21, -44.25, 0]);
  mount('CT1A' + suffix, 'Cage translation stage', [0.00318, -18.923, 0]);
  mount('CT1B' + suffix, 'Cage translation stage', [0, -18.80108, suffix ? 0 : 0.50786]);
  mount('CT1P' + suffix, 'Piezo cage translation stage', [-82, 0, 30]);
  mount('KX1G' + suffix, 'Gimbal mirror mount', [-44.79078, -15.35141, 20.15943]);
  mount('NX1' + suffix, 'Indexing mount', [-59.91921, -39.07248, 54.32177]);
  mount('XYA1' + suffix, 'XY translation adapter', [-85.948, -8.00301, 4]);
  postMounts['XYA1' + suffix].rotationXYZ = [0, 0, 90];
  // The cable exits toward -Y. Seat the opposite edge on the post.
  mount('DDR05' + suffix, 'Direct drive rotation mount', [0, 27, 11.5], undefined, 180);
}
mount('DDR25/M', 'Direct drive rotation mount', [0, 27.8, 11.5], undefined, 180);
mount('PZ631B', 'Piezoelectric optic mount', [-6.77961, -1.77927, 21.92655], 58.42);
mount('VK250', 'Micro V-clamp', [1.905, 0, -28.321], undefined, -90);
mount('VA100C/M', 'Adjustable slit', [0, -20.32, 0]);
mount('SMR2C', 'SM2 slip ring', [0.79371, 0, -5.08]);
postMounts.K6X = {
  kind: 'mount',
  name: 'Six-axis kinematic mount',
  clearance: true,
  origin: [19.12515, -36.64104, 0.47026],
  sockets: [],
};

// The keyway plate has a central tapped hole in addition to the two
// counterbores for the PRM1. Use the flat underside as the post seat.
mount('PRM1SP1', 'Keyway adapter', [1.08982, -0.94632, -1.63063]);
postMounts.PRM1SP1.base = '1/4-20';
mount('PRM1SP1/M', 'Keyway adapter', [3.79988, -0.73423, -1.50632]);
postMounts['PRM1SP1/M'].base = 'M6';
mount('XPCM1', 'Piezo stage cage adapter', [0, 0, 0], undefined, 90);

// Each pack STEP contains one iris. Seat the housing on the post, with
// one shared setscrew at the joint. The stud tip sits below this face.
for (const suffix of ['', '/M']) {
  for (const [size, origin] of [
    [12, [0, -12.827, -0.4064]],
    [15, [0, -14.9098, 0.3175]],
    [20, [0, -17.907, -0.21]],
    [25, suffix ? [0, -21.463, -0.1143] : [-39.46273, -39.51498, 68.32535]],
  ]) {
    const code = 'IDA' + size + suffix + '-P5';
    mount(code, 'Post-mountable iris', origin);
    postMounts[code].base = suffix ? 'M4' : '8-32';
  }
}

for (const [code, origin] of [
  ['MLH05', [-0.39455, 6.31728, 14.42472]],
  ['MLH05/M', [-7.13933, 2.14145, 20.82085]],
  ['MLH8/M', [0, -10, -3.81]],
]) {
  mount(code, 'Mini-series lens mount', origin);
  postMounts[code].base = code.endsWith('/M') ? 'M3' : '4-40';
}
mount('PC2/M', 'Flexure plate clamp', [0, 0, 0]);
postMounts['PC2/M'].base = 'M6';
postMounts['PC2/M'].rotationXYZ = [0, 0, -90];
mount('FOFMS/M-UV', 'Fiber optic filter mount', [-27.77415, -7.54576, 5.67542]);
postMounts['FOFMS/M-UV'].base = 'M6';

mount('NX1N', 'Indexing mount', [-60.58096, -38.67167, 32.93235]);
mount('NX1N/M', 'Indexing mount', [-8.88644, -21.7355, 15.61649]);
mount('RSP1X225/M', 'Indexed rotation mount', [-9.27326, 36.68555, 45.89284]);
postMounts['RSP1X225/M'].rotationXYZ = [0, 0, 90];
mount('SM1ZB/M', 'Z-axis translation mount', [0, 31.75, 5.588], undefined, 180);
mount('SCL04/M', 'Self-centering lens mount', [-17.88419, -71.48133, 14.18424]);
postMounts['SCL04/M'].rotationXYZ = [0, 0, 8.82209];

// Use the center tap of the three on the fixed plate. The KC1 piezo
// mounts have this row on +X, the PIM and PGM mounts on +Z.
for (const code of ['KC1-PZ/M', 'KC1-T-PZ', 'KC1-T-PZ/M']) {
  mount(code, 'Piezoelectric optic mount', [22.43039, 27.43073, 21.92655]);
  postMounts[code].rotationXYZ = [0, 0, -90];
}
for (const code of ['PIM05', 'PIM05/M', 'PIM1', 'PIM1/M'])
  mount(code, 'Piezo motor mirror mount', [-134.60452, 14.37631, 53.23412], undefined, 90);
mount('PGM1SE', 'Piezo gimbal mount', [29.33385, 55.55184, 94.98368], undefined, 90);
mount('PGM1SE/M', 'Piezo gimbal mount', [-92.8365, 28.93374, 64.67666], undefined, 90);

for (const [code, origin] of [
  ['NDM2', [0.52461, -39.19863, 14.155]],
  ['NDM2/M', [0.53356, -39.2382, 13.303]],
  ['NDM4', [0.58799, -39.29258, 13.303]],
  ['NDM4/M', [0.5359, -39.24054, 13.303]],
])
  mount(code, 'Variable ND filter wheel', origin);

// Several slip rings have the same CAD pilot as their imperial equivalents,
// or no cylindrical pilot. The mounting flat is centered through the ring.
for (const [code, origin] of [
  ['C1RC/M', [0, -21.59, 0]],
  ['C2RC/M', [0, -36.83, 0]],
  ['C127RC', [13.65157, 1.98761, 42.10591]],
  ['C127RC/M', [5.59051, 4.80984, 39.19424]],
  ['C50RC/M', [21.78667, 0.69993, 61.67851]],
  ['SM1RC/M', [0, -22.098, 5.08]],
  ['SM1.5RC/M', [-9.36436, -25.80529, 2.89075]],
  ['SM2RC/M', [0, -36.83, 6.35]],
  ['SM30RC/M', [0, -24.13, 0]],
])
  mount(code, 'Slip ring', origin);
mount('SM3RC/M', 'Slip ring', [-0.00179, 6.35, -50.8], undefined, -90);

// Horizontal kinematic platforms. The post bears on the fixed +Z face.
// Transform each top tap from the drawing's XY plane to the bench's XZ plane.
// The knobs hang below the post seat, so these require a narrow post.
function platform(code, origin, top, taps) {
  const [x0, y0, z0] = origin;
  postMounts[code] = {
    kind: 'mount',
    name: 'Kinematic platform',
    clearance: true,
    postOnly: true,
    origin,
    rotateX: 90,
    sockets: taps.map(([x, y, type]) => ({
      x: x - x0,
      y: z0 - top,
      z: y - y0,
      type,
      label: [x, y].join(', ') + ' mm',
    })),
  };
}
for (const suffix of ['', '/M']) {
  const large = suffix ? 'M6' : '1/4-20';
  const small = suffix ? 'M4' : '8-32';
  // The #6-32 payload holes on the imperial KM platforms are unsupported.
  platform(
    'KM100B' + suffix,
    [-7.21003, -11.85561, 2.14589],
    suffix ? -23.2414 : -23.24141,
    suffix
      ? [
          [-13.56003, -18.2056, 'M4'],
          [-13.56004, 0.8444, 'M4'],
          [24.53996, 0.84441, 'M4'],
          [24.53996, 13.54441, 'M4'],
          [24.53997, -11.85559, 'M4'],
        ]
      : [],
  );
  platform('KM200B' + suffix, [19.9136, 19.9136, 84.09567], 56.98117, [
    [39.624, 39.624, large],
    [14.224, 39.624, large],
    [65.024, 39.624, large],
    [39.624, 14.224, large],
    [39.624, 65.024, large],
    ...(suffix
      ? [
          [20.574, 65.024, 'M4'],
          [26.924, 14.224, 'M4'],
          [52.07, 14.224, 'M4'],
          [58.674, 65.024, 'M4'],
        ]
      : []),
  ]);
  platform('POLARIS-K1M4' + suffix, [6.98536, -6.98464, 18.91888], -6.35, [
    [0, -12.7, small],
    [-12.7, 0, small],
    [-17.96051, 17.96051, small],
    [-19.05, -6.35, small],
    [-19.05, 6.35, small],
    [-6.35, 19.05, small],
    [0, 12.7, small],
    [19.05, 0, small],
    [6.35, 19.05, small],
  ]);
}

// KCB cubes have mounting taps on opposite faces. The smooth-rod models
// also have near-identical locking holes at the edges. Keep the actual
// post axis from CAD, which is offset from the center of the box.
export const cubeTaps = new Map();
function cube(code, x, z, bottom, top, small, large) {
  cubeTaps.set(code, {
    type: small,
    point: [x, bottom, z],
    axis: 1,
    side: -1,
    reversible: true,
    exit: { type: large, point: [x, top, z], axis: 1, side: 1 },
  });
}
for (const suffix of ['', '/M']) {
  const small = suffix ? 'M4' : '8-32';
  const large = suffix ? 'M6' : '1/4-20';
  for (const [code, x, z, bottom, top] of [
    ['KCB1', 30.48, 30.48, 0, 48.26],
    ['KCB1C', 6.35, 6.35, -24.13, 24.13],
    ['KCB1E', -105.72785, 54.02387, -7.24991, 41.01009],
    ['KCB1EC', -105.72785, 54.02387, -7.24991, 41.01009],
    ['KCB2', 27.94, -27.94, 0, 76.2],
    ['KCB2C', 27.94, -27.94, 0, 76.2],
    ['KCB2E', 27.94, -27.94, 0, 76.2],
    ['KCB2EC', -10.16, 10.16, -38.1, 38.1],
  ])
    cube(code + suffix, x, z, bottom, top, small, large);
  cube('KCB1P5' + suffix, 6.35, 6.35, -26.797, 26.797, large, large);
}
for (const code of ['KCB05', 'KCB05C', 'KCB05E'])
  cube(code, 19.2786, 19.2786, 0, 30.0736, '4-40', '8-32');
cube('KCB05/M', -4.2418, -4.2418, -15.0368, 15.0368, 'M3', 'M4');
cube('KCB05C/M', 19.2786, 19.2786, 0, 30.0736, 'M3', 'M4');
cube('KCB05E/M', 4.24006, 4.2418, -15.0368, 15.0368, 'M3', 'M4');

// Platforms with their own base hardware, separate from the post taps.
export const opticalPlatforms = {};
// A 75 x 50 mm grid misses each 7 mm clearance center by 0.36 mm.
// M6 clears by 0.5 mm radially. A 1/4 inch screw only clears by 0.325 mm.
opticalPlatforms.PRM1SP3 = {
  kind: 'mount',
  name: 'Horizontal rotation stage riser',
  origin: [8.39145, -7.88149, 0.92651],
  rotationXYZ: [0, 0, 0],
  pattern: {
    thread: 'M6',
    offsets: [-37.5, 37.5].flatMap((x) => [
      [x, -25],
      [x, 25],
    ]),
    label: 'Four M6 clearance holes',
  },
  sockets: [],
};
for (const suffix of ['', '/M']) {
  const small = suffix ? 'M4' : '8-32';
  const thread = suffix ? 'M6' : '1/4-20';
  const pitch = suffix ? 25 : 25.4;
  const half = pitch / 2;
  const tap = (y, z = 0, x = 0) => ({
    type: small,
    x,
    y,
    z,
    label: x || z ? [x, z].join(', ') + ' mm' : 'Center',
  });

  // One screw through the fixed base. The FM90 is in its closed position.
  opticalPlatforms['FM90' + suffix] = {
    kind: 'mount',
    name: 'Flip mount adapter',
    slot: true,
    origin: suffix ? [-6.96533, -3.26647, -0.35831] : [0, -9.017, -0.127],
    rotationXYZ: [0, 0, 0],
    sockets: [
      tap(23.368, 6.096),
      ...[-1, 1].map((s) => tap(23.368, suffix ? -1.27 : -1.143, s * (suffix ? 6.2484 : 6.35))),
    ],
  };
  opticalPlatforms['KPY1' + suffix] = {
    kind: 'mount',
    name: 'Pitch and yaw platform',
    slot: true,
    origin: [0, -6.88848, 0],
    rotationXYZ: [0, 0, 0],
    sockets: [-half, half].map((z) => tap(suffix ? 24.99301 : 25.39941, z)),
  };
  opticalPlatforms['LCPB1' + suffix] = {
    kind: 'mount',
    name: 'Cage plate mounting base',
    origin: [-60.325, 0, 8.89],
    rotationXYZ: [0, 0, 0],
    pattern: {
      thread,
      offsets: [
        [-2 * pitch, 0],
        [2 * pitch, 0],
      ],
      label: 'Two ' + thread + ' cage base slots',
    },
    sockets: [
      { type: 'counterbore', threads: ['M4', '8-32'], x: 0, y: 8.89, z: 0, label: 'Center' },
    ],
  };

  // ETN039959-D02 and DTN000044-D02 specify a fitted base plate.
  // Only the kit meshes include it. Both versions use the same PCB datum.
  for (const code of ['ELL7K', 'ELL10K', 'ELL8K']) {
    const rotary = code === 'ELL8K';
    opticalPlatforms[code + suffix] = {
      kind: 'stage',
      name: rotary ? 'Bracketed rotation stage' : 'Bracketed linear stage',
      origin: rotary ? [30.05563, 7.8694, -19.13823] : [0, -7.42032, 0],
      pattern: {
        thread,
        offsets: rotary
          ? [-3 * half, 3 * half].flatMap((x) => [
              [x, -half],
              [x, half],
            ])
          : [
              [0, -pitch],
              [0, pitch],
            ],
        label: thread + ' bracket slots',
      },
      sockets: [rotary ? tap(21.42032) : tap(18.42032, code === 'ELL7K' ? 0.07898 : 0)],
    };
    if (!rotary) {
      const kit = opticalPlatforms[code + suffix];
      const { y, z } = kit.sockets[0];
      for (const dx of [-5.3, 5.3])
        for (const dz of [-5.3, 5.3])
          kit.sockets.push({ ...tap(y, z + dz, dx), type: suffix ? 'M3' : '4-40' });
      opticalPlatforms[code.slice(0, -1) + suffix] = {
        ...kit,
        bracket: {
          center: code === 'ELL7K' ? 1.7093 : 2.0086,
          pitch,
          slotLength: code === 'ELL7K' ? 6.6 : 21,
        },
      };
    }
  }
}

// The integral bottom stud requires a female tap. It cannot mate with
// another stud or take a cap screw through a counterbore.
for (const [code, origin, height] of [
  ['PM1/M', [0, -13.1445, 0], 31.369],
  ['PM2/M', [0, -23.114, 0], 50.8],
  ['PM3/M', [0, -15.6845, 0], 31.369],
  ['PM3SP/M', [-36.12274, 25.21153, -6.99704], 31.369],
  ['PM4/M', [0, -25.4, 0], 50.8],
  ['PM4SP/M', [-116.1984, 46.70093, 14.05764], 50.8],
  ['PM5', [0, -15.6845, 0], 50.8],
  ['PM5/M', [3.14269, -34.13276, 0], 50.8],
]) {
  const base = code.endsWith('/M') ? 'M4' : '8-32';
  opticalPlatforms[code] = {
    kind: 'mount',
    name: code.includes('SP') ? 'Clamping arm extension' : 'Clamping arm',
    base,
    captive: true,
    origin,
    sockets: [{ type: base, x: 0, y: height, z: 0, label: 'Extension tap' }],
  };
}
