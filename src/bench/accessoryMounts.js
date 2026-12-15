// Local CAD coordinates (mm) on the post contact face, before rotation.
// The drawing determines the thread or clearance. In several exports the
// imperial and metric holes have identical geometry, or only a lead-in.
export const accessoryMounts = {};

function tapped(code, name, origin, rotationXYZ, base = code.endsWith('/M') ? 'M4' : '8-32') {
  accessoryMounts[code] = {
    kind: 'mount',
    name,
    base,
    origin,
    rotationXYZ,
    sockets: [],
  };
}

function pair(code, name, origin, metricOrigin = origin, rotationXYZ) {
  tapped(code, name, origin, rotationXYZ);
  tapped(code + '/M', name, metricOrigin, rotationXYZ);
}

// The post stud is replaced by a #8 or M4 cap screw through the fixed body.
function clearance(code, name, origin, rotationXYZ) {
  accessoryMounts[code] = {
    kind: 'mount',
    name,
    clearance: true,
    origin,
    rotationXYZ,
    sockets: [],
  };
}

// Use the center of the -Y counterbore, between the two bearing lands.
// The KA1G front plate is on +Z. The other KA plates face -Z.
for (const [codes, origin] of [
  [['KA05'], [12.7, 0, 0]],
  [['KA05A'], [13.88578, 17.35764, 18.85898]],
  [['KA05B'], [8.74888, -0.02901, 18.74954]],
  [['KA05D'], [0.00006, -12.69994, 9.599]],
  [
    ['KA05F', 'KA05T', 'KA05TB'],
    [9.09394, 1.97817, 18.73418],
  ],
  [['KA05FA'], [9.09394, 1.97817, 18.70878]],
  [['KA05FB'], [9.00428, -8.14411, 24.79386]],
  [['KA05FD'], [0, -12.7, 12.4184]],
  [['KA05TA'], [9.09394, 1.97817, 18.68338]],
  [['KA05TD'], [0, -12.7, 9.589]],
  [['KA1'], [19.48272, -25.4, 16.51]],
  [['KA1A'], [19.48272, -3.99904, 16.51]],
  [['KA1B'], [19.48272, 41.24507, 37.78667]],
  [['KA1D'], [14.74137, -2.56324, 53.85962]],
  [
    ['KA1F', 'KA1FA', 'KA1FB'],
    [53.48491, 12.03745, 6.61366],
  ],
  [['KA1FD'], [53.48491, 12.03745, 6.6241]],
  [
    ['KA1G', 'KA1GB'],
    [9.35302, 1.22887, 26.39294],
  ],
  [
    ['KA1GA', 'KA1GD'],
    [9.35302, 1.22887, 26.3825],
  ],
  [
    ['KA1T', 'KA1TA'],
    [19.48272, 2.0521, 37.78667],
  ],
  [['KA1TB'], [19.48272, 20.79522, 37.78667]],
  [['KA1TD'], [16.6463, -1.19616, 53.79555]],
  [
    ['KA2', 'KA2A', 'KA2B', 'KA2D', 'KA2T', 'KA2TA', 'KA2TB', 'KA2TD'],
    [0, -35.56, 6.35],
  ],
]) {
  for (const code of codes)
    clearance(code, 'Polaris kinematic mount', origin, [0, code.startsWith('KA1G') ? 90 : -90, 0]);
}

// On multi-axis mounts use the fixed plate, not the XY travel locks.
// K5X1's moving plate extends 0.635 mm below the post face.
for (const [code, origin, yaw] of [
  ['K5X05', [16.06765, -22.91996, 7.07962], -90],
  ['K5X1', [25.4, 0, 7.747], -90],
  ['K5X2', [-64.94142, -8.03939, -6.26769], 90],
  ['K6X05', [2.54, -35.814, -17.272], 90],
  ['K6XS', [0, -39.624, -6.1087], 90],
  ['K6X2', [8.89, -63.246, -17.9578], 90],
  ['POLARIS-05CXY', [0, -19.05, 1.27], -90],
  ['POLARIS-05XY', [0, -25.4, -0.635], -90],
  ['POLARIS-1XY', [0, -31.75, -0.635], -90],
])
  clearance(code, 'Multi-axis mount', origin, [0, yaw, 0]);

pair('AMH1', 'Mirror holder', [0, -25.4, 5.08]);
pair('DMM05', 'Fixed D-mirror mount', [0, -14.605, 1.016]);
pair('DMM1', 'Fixed D-mirror mount', [0, -21.59, -3.175]);
pair('H45P', 'Adjustable 45° mount', [0, 13.48073, 0]);
pair('GM100', 'Gimbal mirror mount', [-1.35977, -31.53034, 2.24548]);
pair('GM200', 'Gimbal mirror mount', [0, -44.45, 43.04895], [-17.64443, -60.2915, 43.04895]);
pair('VM05', 'Vertical drive mirror mount', [0, -18.669, 0], [11.11999, 1.23283, 29.86358]);
pair(
  'VM1',
  'Vertical drive mirror mount',
  [-4.31708, -28.9894, 3.28088],
  [-1.25985, -19.45035, 19.66232],
);
tapped('QM1/M', 'Flexure mirror mount', [0, -4.572, 0]);

pair('OMR', 'Objective mount', [0, -18.288, -4.699]);
pair('CMR', 'Camera lens mount', [0, -20.32, -4.7625], [0, -20.32, 4.7625]);
pair('LM1XY', 'XY lens mount', [0, -25.908, -6.731]);
pair('LM2XY', 'XY lens mount', [-2.95052, -38.55927, 0]);
tapped('LM1-B/M', 'Lens mount', [0, -26.289, 4.7625]);
for (const code of ['CYLCP', 'CYLCPA'])
  pair(
    code,
    'Cylindrical lens cage mount',
    [-0.56759, -33.7492, -4.28153],
    [-7.04852, -37.73297, 1.84488],
  );
clearance('CH1A', 'Cylindrical lens mount', [11.43, 0, -58.42], [-90, 0, 0]);
clearance('CH2B', 'Cylindrical lens mount', [11.43, 10.668, 5.08], [90, 0, 0]);

// Motorized PRM models have their post threads in the rim, not in
// the pattern of tapped holes surrounding the aperture.
for (const [code, origin, thread] of [
  ['PRM1Z8', [-3.81258, 78.40446, 84.07465], '8-32'],
  ['PRM1/MZ8', [99.27936, 110.99347, 127.54695], 'M4'],
  ['PRM1Z8E', [39.62341, 15.83145, -82.56817], '8-32'],
  ['PRM1/MZ8E', [39.62341, 15.83145, -82.56817], 'M4'],
])
  tapped(code, 'Motorized rotation mount', origin, [-90, 0, 0], thread);
pair('PRM05GL5', 'Prism rotation mount', [0, -15.367, 5.08]);
pair('PRM1GL10', 'Prism rotation mount', [-50.49653, -37.33064, 33.87037]);
tapped('DLM1/M', 'Dual rotation mount', [0, -25, 0]);
// The post taps on this edge of the motor housing face +Y in CAD.
for (const code of ['K10CR1', 'K10CR2'])
  pair(code, 'Motorized rotation mount', [0, 40, 1.5], undefined, [180, 0, 0]);

// Use the central tapped hole, not either of the platform counterbores. The
// clamping arm holds a 1″ cube against the pocket floor, 6.35 mm above the
// post and centered over the tap. The pocket is turned 45° so the diagonal
// splitting plane of a seated cube faces +X.
pair('BSH1', 'Beamsplitter platform, 1″ cube', [0, -4.1275, 0], undefined, [0, -45, 0]);
for (const code of ['BSH1', 'BSH1/M'])
  accessoryMounts[code].sockets.push({
    type: 'cubeSeat',
    size: 25.4,
    x: 0,
    y: 6.35,
    z: 0,
    label: 'Top · 1″ cube clamp',
  });
pair('BSH2', 'Beamsplitter platform', [0, -5.715, 0]);
tapped('BSH20/M', 'Beamsplitter platform', [0, -4.1275, 3.302]);
for (const code of ['VBC1', 'VBC2']) pair(code, 'Band V-clamp', [0, -12.7, 0]);
pair('VG100', 'Adjustable optics clamp', [0, 0, -1.27]);
pair('VC1', 'V-clamp', [9.525, -8.636, -5.08]);
for (const code of ['VC3', 'VC3C'])
  pair(code, 'V-clamp', [26.3929, 28.44793, 58.43276], [25.21989, 28.84381, 58.78279]);
pair('VC6', 'V-clamp', [6.27136, -15.82414, 0.38638], [8.08688, -15.79437, -0.59186]);
pair('XF50', 'Translation mount', [-24.99995, -25.4, 0]);
pair('XF100', 'Translation mount', [-49.99995, -25.4, 0]);
pair('TPA01', 'Pitch adapter', [9.9759, 14.39444, 18.38805], [13.39457, 10.76904, 19.04711]);
clearance('FP01', 'Plate holder', [0.254, -10.414, 0]);
clearance('FP02', 'Plate holder', [0, -11.049, -12.7]);
clearance('RFM90', 'Flip mount', [2.3495, -4.73075, -6.35]);
clearance('BP057', 'Pellicle mounting fork', [0, -15.875, -5.969]);
clearance('BP107', 'Pellicle mounting fork', [0, -13.5763, -0.635]);
clearance('BP207', 'Pellicle mounting fork', [0, -19.9644, -0.635]);

// FH2's two Y holes stack filters. The post bears on the single +Z seat.
clearance('FH2', 'Filter holder', [25.4, 4.445, 0], [90, 0, 0]);
clearance('FH2D', 'Dual filter holder', [2.85689, 4.1385, 15.12379], [90, 0, 0]);
clearance('SFH2', 'Filter holder', [10.033, 0, -26.416]);
clearance('SFH3', 'Filter holder', [0, -4.826, 0]);
pair('CFW6', '30 mm cage filter wheel', [-12.7, -28.067, -6.35], [18.57755, -58.73893, 42.81938]);
pair(
  'LCFW5A',
  '60 mm cage filter wheel',
  [-48.51714, -14.69756, 8.59353],
  [-48.91714, -14.69756, 8.69353],
);

tapped('FHB2', 'Fiber holding block', [0, -7.9502, 1.9812]);
tapped('T711/M-250', 'Fiber clamp', [8.91647, -0.93226, 11.89793], undefined, 'M4');
pair('FBA', 'FiberBench accessory adapter', [0, 0, 0]);
tapped('FCM/M', 'Fiber ferrule clamp', [-25.09531, 6.2016, 3.07868]);
for (const [code, y] of [
  ['C059TC', -13.7668],
  ['C127TC', -25.4],
  ['C15TC', -28.702],
  ['C174TC', -35.433],
])
  clearance(code, 'Fiber rotary joint clamp', [0, y, 0]);

// Split tube clamps fasten through the foot with a cap screw.
for (const [code, origin] of [
  ['SM05TC', [0, -15.24, 0]],
  ['SM1TC', [0, -25.4, 0]],
  ['SM1.5TC', [22.33944, 6.1798, 47.12735]],
  ['SM30TC', [0, -25.4, 0]],
  ['SM2TC', [0, -38.1, 0]],
  ['SM3TC', [0, -50.8, 0]],
])
  clearance(code, 'Lens tube clamp', origin);
clearance('CP02B', 'Cage mounting bracket', [0, 0, 0]);
clearance('CP33B', 'Cage mounting bracket', [-9.92715, -0.13557, 0.78347]);
clearance('LCP33B', 'Cage mounting bracket', [0, 0, -6.35]);

// Fixed cage plates and cage adapters. On SP05, SP15 and CPX1 the
// post tap is on an X edge. The Y holes on SP15 lock the cage rods.
for (const code of ['CP02F', 'CP02FP', 'CP08FP', 'CPPC'])
  pair(code, '30 mm cage plate', [0, -20.32, 0]);
for (const code of ['PDMT46', 'PDMT5', 'PDMT8'])
  pair(code, 'Photodiode cage mount', [20.32, 0, -6.985]);
pair('CYCP', 'Cylindrical lens cage mount', [0, -20.32, -3.556]);
pair('CYCPA', 'Cylindrical lens cage mount', [-2.27091, -23.44651, -0.02838]);
for (const code of ['LH160C', 'LH160CA']) pair(code, 'Adjustable cage lens mount', [0, -35.56, 0]);
tapped('LCP05A/M', '60 mm cage plate', [0, -35.56, 0]);
tapped('SCL60CA/M', 'Self-centering cage mount', [0, -38.1, 0]);
tapped('LCFH1/M', 'Cage filter holder', [-37.4213, -4.15112, 5.38989], [0, 0, 90]);
tapped('LCFH2/M', 'Cage filter holder', [-0.00001, -40.259, 1.905]);
tapped('SP04', '16 mm cage plate', [0, 0, 3.18518]);
pair('SP05', 'Cage adapter plate', [-20.32, 0, -4.445], undefined, [0, 90, 90]);
tapped('SP15/M', 'Cage adapter plate', [36.11254, 22.79369, 29.7889], [0, 90, -90]);
tapped('SB1C', 'Compact cage plate', [0.93143, 14.35382, -1.75313], [180, 0, 0]);
tapped('SB1C/M', 'Compact cage plate', [0.34308, -12.28178, -0.32712]);
tapped('CPFB', 'FiberBench cage adapter', [0, 0, 0]);
pair('HCM2A', 'Laser cage mount', [0, -35.56, 53.975], [0, -35.56, 53.175]);
tapped('HCM2/M', 'Laser cage mount', [0, -35.56, 53.175]);

// Mini-series post threads on the 16 mm cage components.
for (const suffix of ['', '/M']) {
  const thread = suffix ? 'M3' : '4-40';
  const face = suffix ? [-0.03981, -13.22169, 0.51349] : [2.37297, -10.77069, -2.42488];
  tapped('SP06' + suffix, 'Removable cage plate', face, undefined, thread);
  tapped('SP06T' + suffix, 'Removable cage plate', [0, -12.4968, -5.08], undefined, thread);
  tapped(
    'SCPU05' + suffix,
    'Rotating cage plate',
    [-32.95351, 0.31977, 4.24943],
    undefined,
    thread,
  );
}
tapped('SPX1/M', 'Translating cage plate', [17.78, 0, 8.89], [0, 0, -90], 'M3');
tapped('CPX1/M', 'Translating cage plate', [24.1273, 0.75862, 8.40711], [0, 0, -90]);
tapped('LCPX1/M', 'Translating cage plate', [0, -41.91, 10.16]);
pair('CPR1', 'Rotating cage plate', [0, -20.32, -6.2484]);
pair('CPU1', 'Rotating cage plate', [-9.56946, -15.24761, 8.00437]);
pair('LCPU2', 'Rotating cage plate', [-34.05002, -22.34126, 15.18471]);
tapped('CRM1', 'Cage rotation mount', [0, -22.352, -3.1115]);
tapped('CRM1L', 'Cage rotation mount', [4.6101, -2.032, 4.75754], [0, 0, 0]);
tapped('LCRM2', 'Cage rotation mount', [0, -35.56, 6.35]);
pair('LCRM2A', 'Cage rotation mount', [0, -35.56, 6.35]);
for (const code of ['CRM1LT/M', 'CRM1T/M'])
  tapped(code, 'Cage rotation mount', [0, -22.352, -3.1115]);

// The slip plate moves independently of the fixed plate carrying the tap.
for (const code of ['SPT1', 'SPT1T', 'SPT1N'])
  pair(code, 'Slip plate positioner', [11.75914, -15.91996, 8.98323]);
pair('SPT1C', 'Slip plate positioner', [20.32, 0, -12.192]);
pair('SPT1CT', 'Slip plate positioner', [14.23904, -21.04859, -8.92375]);
pair('SPT2', 'Slip plate positioner', [0, -35.56, -6.35]);
pair('SPT2C', 'Slip plate positioner', [0, -35.56, 53.975]);
for (const code of ['ST1XY-A', 'ST1XY-D', 'ST1XY-S'])
  pair(code, 'XY translation mount', [33.02, 0, -0.889]);
pair('SM1ZP', 'Z-axis lens mount', [-6.47425, -25.6226, -5.77211], [-6.47425, -24.8225, -5.77211]);
pair(
  'PXT1',
  'Photomultiplier housing',
  [-18.15092, -25.05025, 3.46426],
  [-18.74656, -25.63316, 4.28182],
);

// Use the central tap in the stationary plate. On KC1 and KC2 the
// neighboring holes are for adjusters or cage locks. Their outer ends
// and the adjustment screws can project below the post seat.
for (const [codes, origin, metricOrigin] of [
  [
    ['KC05', 'KC05-T'],
    [13.462, -4.699, 5.207],
  ],
  [
    ['KC1', 'KC1L'],
    [0, -29.21, -12.0015],
  ],
  [['KC1-T'], [0, -29.21, -10.795]],
  [['KC1T'], [0, -29.21, -13.39108], [0, -29.21, -13.26369]],
  [
    ['KC1-S', 'KC1XY'],
    [10.84573, -9.92784, -30.42117],
  ],
  [
    ['KC1-P', 'KC1T-P'],
    [1.38083, -25.60901, -19.37874],
  ],
  [
    ['KC2', 'KC2L'],
    [0, -44.45, 7.62],
  ],
  [
    ['KC2-T', 'KC2T'],
    [-68.39916, -22.76547, 23.242],
    [38.69287, -33.48566, -34.35045],
  ],
  [['KC5X1'], [0, -31.75, 0]],
]) {
  for (const code of codes) pair(code, 'Kinematic cage mount', origin, metricOrigin);
}

// The right-angle mounts have their large post taps normal to the
// plane containing the two optical ports. Neither port is a post seat.
for (const suffix of ['', '/M']) {
  const large = suffix ? 'M6' : '1/4-20';
  for (const [code, offset] of [
    ['KCB1P', 5.08],
    ['KCB1PB', 6.35],
  ])
    tapped(code + suffix, 'Right-angle cage mount', [offset, -offset, -26.797], [-90, 0, 0], large);
  tapped('KCB2P' + suffix, 'Right-angle cage mount', [-10.16, -38.1, 10.16], undefined, large);
  tapped('LC1A' + suffix, 'Swivel cage mount', [0, -63.4746, 0], undefined, large);
  const swivel = suffix ? [0, -11.7856, 0] : [4.1857, -34.64502, 2.35518];
  tapped('LC1AR' + suffix, 'Swivel cage mount', swivel, undefined, large);
}
pair('CB1', 'Cage U-bench', [-1.08358, -26.03437, -11.28649], [-10.06256, -26.6914, -5.94682]);
pair('CBB1', 'Cage U-bench', [-1.08358, -26.03437, -11.28649], [-0.98198, -26.03437, -11.18489]);
pair('CBB1RC', 'Cage U-bench', [-6.35, 0, -6.35], [-6.2484, 0, -6.248]);

tapped('AT1', 'Alignment tool', [0, -15, 4.8]);
for (const code of ['EDU-VS1', 'EDU-VS2'])
  pair(code, 'Viewing screen', [20, 5, -12], undefined, [-90, 0, 0]);
tapped('VA100', 'Adjustable slit', [0, -19.4183, 4.826]);
pair('VS100', 'Adjustable slit', [0, -19.4183, 4.826]);
pair('SH05', 'Beam shutter', [-38.74848, -21.52698, 9.89955]);
pair('SH05R', 'Beam shutter', [-3.81, 0, -17.78]);
pair('SH1', 'Beam shutter', [21.59, 0, -20.32], [21.59, 0.00254, -20.32]);
for (const code of ['SHCP025', 'SHCP05']) pair(code, 'Shutter cage adapter', [0, -20.32, 0]);
tapped('SHB05CP', 'Shutter cage adapter', [0, -20.32, 0]);
tapped('SHM05', 'Shutter mount', [0, -23.71706, 0]);
pair('SHM1', 'Shutter mount', [0, -36.56078, -1.27]);
pair('MFF001', 'Motorized mirror flipper', [-8.80045, -19.9808, -22.29773]);
for (const code of ['BT600', 'BT610']) pair(code, 'Beam trap', [0, 0, 35]);
// The entrance faces -Z in the STEP. Its Ø11 mm bore is 25 mm above the M4
// tap and its 40 × 50 mm front plate is 38 mm ahead of it.
Object.assign(accessoryMounts['BT610/M'], {
  head: 'stop',
  rotationXYZ: [0, -90, 0],
  center: 25,
  faceOffset: 38,
  diameter: 40,
});
for (const code of ['NLCH1', 'NLCH2']) pair(code, 'Crystal oven', [0, -0.0188, 1.875]);
for (const code of ['FW6', 'FW12']) pair(code, 'Motorized filter wheel', [0, -52.76362, 2.5]);
pair('FW103', 'Motorized filter wheel', [12.46516, -41.44753, 37.86053]);

// Separate imperial and metric post taps on the same face. Choose
// the M4 hole for a metric TR post, not the nearby 8-32 or M6 tap.
tapped('CFH1', 'Cage filter holder', [-20.32, 0, -6.8834], [0, 0, 90], 'M4');
tapped('CFH1R', 'Cage filter holder', [-20.32, 0, 2.5146], [0, 0, 90], 'M4');
tapped('SCFW6', '16 mm cage filter wheel', [0, -20.955, -5.08], undefined, 'M4');
tapped('LCFW5', '60 mm cage filter wheel', [-24.9936, -43.08348, -24.892], undefined, 'M4');
for (const code of ['FW102C', 'FW102C-EC', 'FW102CNEB', 'FW212C', 'FW212CNEB'])
  tapped(code, 'Motorized filter wheel', [-36.7663, -5.75725, 43.42008], undefined, 'M4');

// These coupler bases have separate M6 and 1/4-20 post taps, 7.62 mm
// apart. Use the M6 seat for the metric breadboard and pillar posts.
// Use the full-width feet as the board datum. A narrow post fits
// 0.381 mm deeper in the recess between the feet.
// The adjustable models reverse the order of the two taps in CAD.
for (const band of ['780', '780PM', '1064', '1064PM', '1310', '1310PM', '1550', '1550PM']) {
  for (const end of ['FC', 'APC']) {
    if (band === '1550PM' && end === 'APC') continue;
    tapped('FBC-' + band + '-' + end, 'Fiber coupler', [0, 0, -3.81], undefined, 'M6');
  }
}
for (const [code, origin] of [
  ['FBP-A-FC', [0, -4.699, 3.81]],
  ['FBP-A-SMA', [0, 0, 3.81]],
  ['FBP-B-FC', [0, -0.27908, 3.80873]],
  ['FBP-B-SMA', [0.09687, 0, 3.81]],
  ['FBP-C-FC', [0, 0.36915, 3.07419]],
  ['FBP-C-SMA', [0, -0.29134, 3.81262]],
])
  tapped(code, 'Adjustable fiber coupler', origin, undefined, 'M6');

for (const [degrees, imperial, metric] of [
  [4, [-55.56942, 13.6947, 21.84292], [-74.02727, 14.78075, 30.84504]],
  [8, [-38.54218, 28.45944, 2.89847], [-9.92808, 16.73014, -4.23208]],
  [16, [-62.94101, 14.77437, 23.78136], [-22.81977, 19.55298, -0.63658]],
  [24, [-41.66962, 13.15555, 11.96647], [-46.76335, 12.93834, 14.80193]],
  [30, [-76.34652, 13.4942, 31.94367], [-39.85952, 10.45327, 14.75594]],
  [32, [-76.34652, 13.4942, 31.94367], [-39.85952, 10.45327, 14.75594]],
  [35.3, [0, 0, -6.35]],
  [40, [-87.87867, 10.65622, 36.79306], [-71.86107, -6.50332, 39.99873]],
  [45, [-87.87867, 10.65622, 36.79306], [-71.86107, -6.50332, 39.99873]],
  [54.7, [0, 0, -6.35]],
])
  pair('AM' + String(degrees).replace('.', '') + 'C', degrees + '° angle block', imperial, metric);

for (const suffix of ['', '/M']) {
  const large = suffix ? 'M6' : '1/4-20';
  const small = suffix ? 'M4' : '8-32';
  const tiny = suffix ? 'M3' : '4-40';
  for (const [code, origin] of [
    ['MK05', [26.00136, -4.37072, -17.34919]],
    ['MK7', [26.00136, -4.37072, -17.34919]],
    ['MK10', [26.00136, -4.37072, -17.34919]],
    ['MK05PM', [0, -10.20831, 0]],
    ['MK05S', [1.43, -10.7061, suffix ? -10.3468 : -10.26642]],
    ['MCXY05', [13.97205, -0.20828, 28.6834]],
  ])
    tapped(code + suffix, 'Mini-Series mount', origin, undefined, tiny);
  tapped(
    'MSCL2' + suffix,
    'Mini-Series clamp',
    suffix ? [0, 7.62, 0] : [0, -7.62, 0],
    suffix ? [180, 0, 0] : undefined,
    tiny,
  );
  tapped(suffix ? 'MA45-50/M' : 'MA45-2', '45° adapter', [0, 0, 0], undefined, large);
  tapped(
    'POLARIS-MA45' + suffix,
    '45° adapter',
    [0, suffix ? -10.27938 : -10.67308, 0],
    undefined,
    large,
  );
  tapped('KCP05' + suffix, 'Mirror centering plate', [0, 0, 6.6548]);

  for (const [code, base, origin, height] of [
    ['RM1F', large, suffix ? [12.4968, 0, 12.4968] : [0, -12.7, 0], suffix ? 24.9936 : 25.4],
    ['RM1FA', small, [0, suffix ? -12.4968 : -12.7, 0], suffix ? 24.9936 : 25.4],
    ['FW103H', small, [12.46516, -41.6839, 37.86053], 106],
    ['FW103S', small, [12.46516, -41.6839, 37.86053], 106],
  ]) {
    const sku = code + suffix;
    tapped(
      sku,
      code.startsWith('FW') ? 'Filter wheel' : 'Construction cube',
      origin,
      undefined,
      base,
    );
    accessoryMounts[sku].sockets.push({ type: base, x: 0, y: height, z: 0, label: 'Opposite tap' });
    if (code === 'FW103H') accessoryMounts[sku + '~2'] = accessoryMounts[sku];
  }

  for (const code of ['MA1', 'MA3']) {
    accessoryMounts[code + suffix] = {
      kind: 'mount',
      rotationXYZ: [0, 0, 0],
      name: 'Post mounting adapter',
      origin: [0, 55.88, 0],
      base: large,
      sockets: [0, -12.7, 12.7].map((z) => ({
        x: 17.018,
        y: 12.446,
        z,
        label: z + ' mm',
        ...(code === 'MA1' ? { type: 'counterbore', threads: ['M4', '8-32'] } : { type: small }),
      })),
    };
  }
}

for (const code of ['FW102B', 'FW212B'])
  tapped(code, 'Filter wheel', [0, 0, 25.1968], undefined, 'M6');
tapped('LTFW6', 'Filter wheel', [14.53827, -52.13537, -5.27298]);
for (const suffix of ['', '/M']) {
  for (const [code, post, mirror] of [
    ['KCP1', 6.8834, -7.62],
    ['KCP2', 10.541, -12.065],
  ]) {
    const sku = code + suffix;
    tapped(sku, 'Mirror centering plate', [0, 0, post]);
    accessoryMounts[sku].sockets.push({
      x: mirror - post,
      y: 6.35,
      z: 0,
      type: suffix ? 'M4' : '8-32',
      label: 'Mirror mount',
    });
  }
}

for (const suffix of ['', '/M']) {
  const large = suffix ? 'M6' : '1/4-20';
  const small = suffix ? 'M4' : '8-32';
  for (const [code, origin] of [
    ['VFA133', suffix ? [-4.15867, -46.72587, 14.09446] : [-14.18774, -85.98128, -9.75974]],
    ['VFA213', [0, -47.19977, 5.715]],
    ['VFA275', [0, -50.40156, 0]],
    ['VFA275A', [0, -50.40156, 0]],
    ['VFA338', suffix ? [58.20232, -1.01579, 84.27176] : [0, -57.96006, 5.715]],
    ['VFA450', [0, -75.60234, 5.715]],
  ])
    tapped(code + suffix, 'Vacuum flange adapter', origin, undefined, large);

  for (const drive of ['-Z7', '-Z7E'])
    tapped(
      'PRM1' + suffix + drive,
      'Motorized rotation mount',
      [-25.69686, 18.89843, -31.36211],
      [-90, 0, 0],
      small,
    );

  tapped('LB2' + suffix, 'Beam block', [0, 37.5, -2.5], [180, 0, 0]);
  tapped('LB2L' + suffix, 'Liquid-cooled beam block', [0, 37.5, -3.5], [180, 0, 0]);
}
tapped('POLARIS-19S50/M', 'Fixed mirror mount', [-14.8747, -4.51968, -7.81375], undefined, 'M6');
