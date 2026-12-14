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

// The post bears on the +Z cage plate, offset from the wheel axis.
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
