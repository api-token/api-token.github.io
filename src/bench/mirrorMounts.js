// Origins are the mounting-hole centers on the fixed plate's post contact face,
// in mm in each local CAD file. Knobs and chamfers can put both the model bound
// and the end of the cylindrical bore off that plane. Rotate the inward normal
// to +Y and the front plate toward +X (XYZ Euler degrees).
export const mirrorMounts = {};

function mount(name, origin, rotationXYZ, base) {
  return {
    kind: 'mount',
    name,
    origin,
    rotationXYZ,
    sockets: [],
    ...(base ? { base } : { clearance: true }),
  };
}

// The drawing specifies the tap. Some simplified metric meshes use the same
// hole diameter as the imperial model. The two exports can also differ in pose.
for (const [code, origin, rotation, metricOrigin = origin, metricRotation = rotation] of [
  ['KM05', [1.1477, -15.23037, -9.37337], [0, 90, 0]],
  ['KM05BP', [-14.732, 0, 3.937], [0, 90, 0]],
  ['KM05CP', [-16.002, -5.08, 14.7828], [0, 90, 0]],
  ['KM05D', [-14.732, 0, 3.937], [0, 90, 0]],
  ['KM05DL', [0.9144, -15.6464, -8.28675], [0, 90, 0]],
  ['KM05DR', [-14.732, 0, 3.937], [0, 90, 0]],
  ['KM05FL', [-10.16, 0, 4.572], [90, 0, 90]],
  ['KM05FR', [0, -10.16, 4.572], [90, 0, 0]],
  ['KM05S', [-13.97, -0.762, -5.5118], [0, 90, 0]],
  ['KM05SL', [14.732, 0, 3.937], [0, 90, 0]],
  ['KM05T', [1.1477, -15.23037, -9.37337], [0, 90, 0], [-71.03577, -54.49806, 3.937]],
  ['KM100CP', [-31.66558, 0.76785, -1.08884], [0, 0, 90]],
  ['KM200CP', [26.2636, -16.7005, -20.7264], [180, 0, 90]],
  ['KMS', [0, -15.875, -3.556], [0, -90, 0], [0.32466, -6.15457, 5.88646], [0, 180, 0]],
  ['KMSR', [-65.05271, 26.01431, 69.96378], [0, 90, 0], [-12.7, -4.67897, 8.38041]],
  ['KMSS', [0, -15.875, 9.3091], [0, -90, 0]],
  ['KS05', [-14.732, 0, -5.207], [0, 90, 0], [1.1477, -15.23037, -9.95757]],
  ['KS05K', [1.1477, -15.23037, -9.95757], [0, 90, 0]],
  ['KS05T', [-11.43714, -22.94483, 11.6149], [0, 90, 0]],
]) {
  const name = code.startsWith('KS') ? 'Precision mirror mount' : 'Kinematic mirror mount';
  mirrorMounts[code] = mount(name, origin, rotation, '8-32');
  mirrorMounts[code + '/M'] = mount(name, metricOrigin, metricRotation, 'M4');
}

// #8 / M4 counterbores take a cap screw in place of the TR post's stud.
// Use one seat per mount, selecting the middle hole on three-hole faces.
for (const [codes, origin, rotation] of [
  [
    ['KM100-E01', 'KM100-E03', 'KM100-E04'],
    [5.57099, -9.0665, -14.7193],
    [0, 90, 0],
  ],
  [['KM100C'], [-24.511, -6.731, 0], [0, -90, 0]],
  [['KM100BP'], [-20.76252, 4.83153, -26.60278], [0, -90, 0]],
  [['KM100CL'], [-18.669, -49.911, 0], [0, -90, 0]],
  [['KM100D'], [28.19063, -1.27, -7.6073], [0, 90, 0]],
  [['KM100DL'], [6.604, -21.209, 7.6073], [0, -90, 0]],
  [['KM100S'], [-0.4445, -24.9555, 3.63514], [0, 90, 0]],
  [['KM100SL'], [-11.16891, -1.27, -24.13], [0, 0, 0]],
  [['KM100T'], [2.21153, -24.63558, -1.14978], [0, -90, 0]],
  [['KM1CE'], [0.4445, -24.9555, -5.08], [0, 90, 0]],
  [
    ['KM200', 'KM200-E02', 'KM200-E03'],
    [38.1, -1.524, -8.5725],
    [0, 90, 0],
  ],
  [['KM200BP'], [109.291, -42.97574, -35.58792], [0, -90, 0]],
  [['KM2536'], [4.90855, -54.61392, 6.02487], [0, 0, 0]],
  [['KM200S'], [38.1, -1.524, 8.5725], [0, -90, 0]],
  [['KM200SL'], [38.1, -1.524, -18.7325], [0, 90, 0]],
  [['KM200T'], [37.19728, 0, 80.2543], [0, -90, 0]],
  [['KM2CE'], [39.624, 0, 79.01567], [0, -90, 0]],
  [['KS05RS'], [24.13, -1.27, 18.288], [0, -90, 0]],
  [
    ['KS1-Z6', 'KS1-Z7', 'KS1-ZST'],
    [3.96282, 0, 16.859],
    [0, -90, 0],
  ],
  [['KS1-Z8'], [0, -25.4, -14.4145], [0, 90, 0]],
  [['KS1-Z9'], [0, -25.4, -14.27152], [0, 90, 0]],
  [
    ['KS1CE', 'KS1T'],
    [13.36764, 4.94699, 39.00021],
    [0, -90, 0],
  ],
  [['KS1D'], [25.4, 0, 7.747], [0, -90, 0]],
  [['KS1R'], [-40.21233, -19.38319, 17.17029], [0, 90, 0]],
  [['KS1RS'], [7.747, -29.66932, -79.248], [0, 0, 0]],
  [['KS1SC'], [45.54639, 5.46252, -36.6494], [0, 90, 0]],
  [['KS1TV'], [24.36369, 4.2605, 33.49827], [0, -90, 0]],
  [
    ['KS2', 'KS2D'],
    [39.624, 0, -7.747],
    [0, -90, 0],
  ],
  [['KS2RS'], [54.102, 0, 0], [0, -90, 0]],
  [['KS2T'], [42.99241, 19.24515, 78.25091], [0, -90, 0]],
  [['KS3'], [28.28332, -14.949, 23.78029], [0, -90, 0]],
  [['KS4'], [72.39, 0, 0], [0, -90, 0]],
]) {
  for (const code of codes) {
    const name = code.startsWith('KS') ? 'Precision kinematic mount' : 'Kinematic mirror mount';
    mirrorMounts[code] = mount(name, origin, rotation);
  }
}

// The small holes beside the Polaris counterbore are alignment pin features.
// Even the metric optic-size variants here have a dual #8 / M4 clearance.
for (const [suffixes, origin, rotation = [0, -90, 0]] of [
  [
    ['05', '05C4', '05G4', '05S1', '05S2'],
    [0.254, -12.446, 3.50291],
  ],
  [
    ['05F1', '05F2'],
    [-1.778, -10.922, -12.55268],
    [0, 90, 0],
  ],
  [['05F6'], [-1.778, -10.922, -12.55325], [0, 90, 0]],
  [['05P2'], [-22.81257, 0.80293, -8.8624], [0, 90, 0]],
  [['05T1'], [-1.778, -10.922, -11.69403], [0, 90, 0]],
  [
    ['05T2', '05T6'],
    [-1.778, -10.922, -11.70235],
    [0, 90, 0],
  ],
  [['05VS2'], [0, -12.7, 8.96484]],
  [['05VS2L'], [-12.7, 0, 56.283]],
  [
    ['05XY', '1S2P'],
    [0, -25.4, 6.35],
  ],
  [['1'], [-0.635, -24.765, 2.9591], [0, 90, 0]],
  [['1-2AH'], [-18.415, -6.97653, 0], [0, 90, 0]],
  [['1-H'], [-18.415, -6.985, 0], [0, 90, 0]],
  [
    ['1C4', '1G4', '1S4', '1S5', '25F4/M', '25S4/M'],
    [25.37115, 3.2241, 32.02671],
  ],
  [['1E'], [18.4277, -6.9723, 9.525]],
  [['1E2'], [6.9723, -17.145, 22.25192], [0, 0, -90]],
  [['1E3'], [6.9723, -9.525, 18.4277], [0, 0, -90]],
  [
    ['1F', '1T'],
    [0, -25.4, -3.302],
  ],
  [
    ['1F1', '1F2', '1VS2'],
    [0, -25.4, -49.933],
  ],
  [
    ['1F6', '1T8', '1T8H'],
    [0, -25.4, -0.762],
  ],
  [
    ['1PZ', '1PZ2'],
    [5.47562, 10.56829, 2.3638],
    [180, 0, 90],
  ],
  [['1S3P'], [-23.26762, 194.0576, 15.60996]],
  [['1T1'], [17.82753, -14.63504, 8.72442]],
  [['1T2'], [17.88271, -14.64161, 8.73099]],
  [['1T3'], [0, -25.4, 3.29748]],
  [['1VS2L'], [-25.4, 0, -361.57581]],
  [['1XY'], [0, -31.75, 7.62]],
  [['15F4'], [25.37115, -3.1259, 33.29671]],
  [['15S4'], [47.78903, 25.7838, 60.33778]],
  [['15VS2'], [25.37115, -3.1259, 33.29763]],
  [['15VS2L'], [-31.75, 0, -11.17692]],
  [
    ['15XY', '50F4/M', '50S4/M'],
    [0, -35.56, 6.35],
  ],
  [['19F4/M'], [19.05, 0, -7.62]],
  [
    ['19G4', '19S4'],
    [0, -19.05, -1.27],
  ],
  [
    ['2', '2F1', '2F2', '2S1', '2S2', '2S2P', '2S3'],
    [25.37657, 5.06925, 51.29502],
  ],
  [
    ['2F', '2F3', '2T', '2T2', '2T3'],
    [35.76094, 4.57332, 46.15221],
  ],
  [['2T1'], [40.54672, 14.66613, 49.80752]],
  [['2VS2'], [25.37657, 5.06925, 53.20002]],
  [['2VS2L'], [-35.56, 0, -13.335]],
  [['3S4'], [50.85713, -1.75775, 86.29415]],
  [['3S5'], [50.85713, -1.75775, 84.79555]],
]) {
  for (const suffix of suffixes)
    mirrorMounts['POLARIS-K' + suffix] = mount('Polaris kinematic mount', origin, rotation);
}

// Take the middle counterbore where the base has a row of three.
for (const [suffix, origin] of [
  ['B05F', [6.98718, 2.80558, 9.96535]],
  ['B05G', [5.31279, 6.56133, 12.53659]],
  ['B05S', [-9.26468, 1.07984, 24.5363]],
  ['B1F', [17.54166, -1.32918, 20.12418]],
  ['B1G', [-1.26032, 4.72916, 38.59541]],
  ['B1S', [0, -19.05, 7.5776]],
  ['B2F', [51.55935, 1.82273, 55.09567]],
  ['B2S', [0, -38.1, -1.952]],
  ['C05G', [4.24575, 2.50167, 12.58717]],
  ['C1G', [11.54725, 5.154, 20.26767]],
  ['C2G', [-59.3319, -14.05535, 19.537]],
]) {
  mirrorMounts['POLARIS-' + suffix] = mount('Polaris fixed mount', origin, [0, 90, 0]);
}

// The metric suffix on these prism and V-clamp mounts applies to the
// payload hardware. All but the KM05PM pair have a #8/M4 clearance seat.
for (const suffix of ['', '/M']) {
  mirrorMounts['KM05PM' + suffix] = mount(
    'Kinematic prism mount',
    [1.1477, -15.23037, -9.37337],
    [0, 90, 0],
    suffix ? 'M4' : '8-32',
  );
  for (const code of ['KM100LM', 'KM100PM', 'KM100P']) {
    const x = code === 'KM100P' ? 25.3983 : 25.4;
    mirrorMounts[code + suffix] = mount('Kinematic mount', [x, 0, 5.08], [0, -90, 0]);
  }
  mirrorMounts['KM200PM' + suffix] = mount(
    'Kinematic prism mount',
    [-19.7104, -19.9136, 0],
    [0, 90, 0],
  );
  mirrorMounts['KM200V' + suffix] = mount(
    'Kinematic V-clamp mount',
    [-19.7104, 0, 19.9136],
    [90, 0, 90],
  );
}
mirrorMounts.KM100V = mount('Kinematic V-clamp mount', [27.04349, -1.26611, 4.39555], [0, -90, 0]);
mirrorMounts['KM100V/M'] = mount('Kinematic V-clamp mount', [25.4, 0, 5.08], [0, -90, 0]);
mirrorMounts.KM100WFS = mount('Wavefront sensor mount', [25.4, 0, 5.08], [0, -90, 0]);
mirrorMounts.KM200HM = mount('Crystal oven mount', [-19.7104, -19.9136, 0], [0, 90, 0]);
