// Additional axial interfaces from the Thorlabs post drawings. The
// tightening holes across the shaft are not threaded mounting points.
export const posts = {};
function pillar(code, length, base, origin = [0, -length / 2, 0]) {
  posts[code] = {
    name: 'Pillar post',
    kind: 'riser',
    length,
    base,
    origin,
    shaft: code.startsWith('RS') && !/P(8E|4M|\/M)?$/.test(code) ? 'RS' : undefined,
    sockets: [{ x: 0, y: length, z: 0, type: base, label: 'Center' }],
  };
  return posts[code];
}
function stud(code, length, base, thread, kind = 'riser') {
  posts[code] = {
    name: 'Optical post',
    kind,
    length,
    base,
    sockets: [{ x: 0, y: length, z: 0, type: 'stud', thread, label: thread + ' stud' }],
  };
  return posts[code];
}
// P-series pillar posts have a Ø37.74 mm body.
for (const mm of [25, 30, 50, 75, 100, 125, 150, 200, 250, 300, 350])
  pillar('P' + mm + '/M', mm, 'M6').footRadius = 18.87;
for (const n of [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 14])
  pillar('P' + n, n * 25.4, '1/4-20').footRadius = 18.87;

for (const [size, mm] of [
  ['05', 12.5],
  ['075', 19],
  [1, 25],
  [1.5, 38],
  [2, 50],
  [2.5, 65],
  [3, 75],
  [3.5, 90],
  [4, 100],
  [6, 155],
]) {
  const inches = size === '05' ? 0.5 : size === '075' ? 0.75 : size;
  pillar('RS' + size + 'P/M', mm, 'M6').pedestal = 'CF';
  pillar('RS' + size + 'P4M', mm, 'M4').pedestal = 'CF';
  pillar('RS' + size + 'P', inches * 25.4, '1/4-20').pedestal = 'CF';
  pillar('RS' + size + 'P8E', inches * 25.4, '8-32').pedestal = 'CF';
}
pillar('RS1G', 25.4, '1/4-20', [-0.71738, 0, 20.30062]);
pillar('RS2G', 50.8, '1/4-20', [-23.99989, -50.8, 24.12934]);
pillar('RS25G/M', 25, 'M6', [-16.99754, 0, 20.36407]);
pillar('RS50G/M', 50, 'M6', [-30.52074, 0, 20.36407]);

for (const suffix of ['C', 'T']) {
  pillar('RS100' + suffix + '/M', 100, 'M6');
  pillar('RS100P4' + suffix + '/M', 100, 'M4');
  pillar('RS4' + suffix, 101.6, '1/4-20');
  pillar('RS4P8' + suffix, 101.6, '8-32');
  stud('TR75' + suffix + '/M', 75, 'M6', 'M4', 'post');
  stud('TR3' + suffix, 76.2, '1/4-20', '8-32', 'post');
}
for (const suffix of ['', '/M']) {
  const base = suffix ? 'M6' : '1/4-20';
  const thread = suffix ? 'M4' : '8-32';
  const small = suffix ? 'M3' : '4-40';
  stud('TRT2' + suffix, 50.8, base, thread, 'post');
  pillar('MSCB1' + suffix, 12.7, small);
  pillar('MSCB3' + suffix, 12.7, thread);
  for (const [size, length] of [
    ['05', 12.4968],
    [1, 24.9936],
    [1.5, 37.9984],
    [2, 50.0126],
    [3, 75.0062],
  ])
    stud(
      'MS' + size + 'R' + suffix,
      suffix ? length : (size === '05' ? 0.5 : size) * 25.4,
      small,
      small,
    ).miniPost = true;

  // These irises include a removable TR3 or TR75/M. The assembled post
  // still fits a holder, but its upper stud is already occupied.
  for (const iris of [
    '8',
    '12',
    '12SS',
    '12Z',
    '15',
    '20',
    '25',
    '25SS',
    '25Z',
    '36',
    '37Z',
    '50',
    '50Z',
    '75Z',
  ])
    posts['ID' + iris + suffix] = {
      name: 'Post-mounted iris',
      kind: 'post',
      base,
      length: suffix ? 75 : 76.2,
      sockets: [],
    };
}

// Neither a pedestal foot nor a Ø12 mm shaft fits a Ø12.7 mm TR clamp.
for (const [size, length] of [
  [14, 14.4272],
  [20, 20],
  [25, 25],
  [29, 29.6672],
  [38, 37.9984],
  [50, 50],
])
  stud('TRP' + size + '/M', length, 'M6', 'M4').pedestal = 'MSC';
for (const [size, length] of [
  ['057', 14.4272],
  ['075', 19.05],
  [1, 25.4],
  [1.17, 29.6672],
  [1.5, 38.1],
  [2, 50.8],
])
  stud('TRP' + size, length, '1/4-20', '8-32').pedestal = 'MSC';
for (const length of [20, 30, 40, 50, 75, 100, 150, 200, 250, 300]) {
  const code = 'TR' + length + '/M-JP';
  stud(code, length, 'M6', 'M4');
  if (length <= 100) posts[code + '-P5'] = posts[code];
}
// The drawing specifies an M6 base, despite the simplified Ø3.3 CAD bore.
posts['TRP50/M'].origin = [0, 0, 0];

// The Polaris catalog titles call out only the upper hole. The post
// drawings also specify a larger axial tap on the underside.
for (const [size, length] of [
  ['1', 25.4],
  ['15', 38.1],
  ['2', 50.8],
  ['246/M', 24.6],
  ['373/M', 37.3],
  ['496/M', 49.6],
  ['238', 60.452],
  ['3', 76.2],
  ['4', 101.6],
  ['605/M', 60.5],
  ['746/M', 74.6],
  ['996/M', 99.6],
]) {
  const metric = size.endsWith('/M');
  const type = metric ? 'M4' : '8-32';
  const post = {
    name: 'Polaris post',
    kind: 'riser',
    shaft: 'RS',
    length,
    base: metric ? 'M6' : '1/4-20',
    sockets: [{ x: 0, y: length, z: 0, type, label: 'Center' }],
  };
  posts['PLS-P' + (size === '15' ? '150' : size)] = post;
  if (length <= 50.8) posts['PLS-H' + size] = { ...post, kind: 'post', shaft: 'TR' };
}

for (const [size, length, origin] of [
  ['1', 25.4, [7.56405, 5.19443, 17.35641]],
  ['2', 50.8, [0, -25.4, 0]],
  ['238', 60.452, [4.52801, -57.60025, 16.20584]],
  ['3', 76.2, [-18.47742, -107.3213, 30.89363]],
  ['4', 101.6, [8.57973, -98.99788, -6.29525]],
  ['242/M', 24.2, [21.55526, 6.24073, 9.14283]],
  ['492/M', 49.2, [26.56008, -3.36958, 36.46055]],
  ['605/M', 60.5, [9.641, -90.78862, 15.49022]],
  ['746/M', 74.6, [13.48095, -91.77396, 4.55402]],
  ['996/M', 99.6, [31.4572, -104.28381, -13.41743]],
]) {
  const metric = size.endsWith('/M');
  posts['PLS-T' + size] = {
    name: 'Polaris three-tap post',
    kind: 'riser',
    shaft: 'RS',
    length,
    origin,
    base: metric ? 'M6' : '1/4-20',
    rotationXYZ: size === '238' ? [0, 90, 0] : undefined,
    sockets: [0, -9.5, 9.5].map((x) => ({
      x,
      y: length,
      z: 0,
      type: metric ? 'M4' : '8-32',
      label: x + ' mm',
    })),
  };
}

for (const suffix of ['', '/M']) {
  const thread = suffix ? 'M6' : '1/4-20';
  const pitch = suffix ? 25 : 25.4;
  for (const [inches, origin] of [
    [8, [-19.25986, -102.19206, 4.69824]],
    [10, [0, -14.6685, 0]],
    [12, [0, -14.6685, 0]],
    [14, suffix ? [-21.03729, -189.3789, 13.10046] : [-19.25986, -178.39206, 4.69824]],
  ]) {
    const length = inches * 25.4;
    posts['DP' + inches + 'A' + suffix] = {
      kind: 'riser',
      name: 'Damped post',
      origin,
      length,
      pattern: {
        thread,
        offsets: [
          [-pitch, 0],
          [pitch, 0],
          [0, -pitch],
          [0, pitch],
        ],
        label: '4 counterbores · ' + 2 * pitch + ' mm cross',
      },
      sockets: [{ x: 0, y: length, z: 0, type: thread, label: 'Center' }],
    };
  }
  for (const code of ['BT500', 'BT510', 'LB1']) {
    posts[code + suffix] = {
      kind: 'post',
      name: code === 'LB1' ? 'Post-mounted beam block' : 'Post-mounted beam trap',
      base: thread,
      origin:
        code === 'LB1'
          ? [-22.68236, suffix ? -73.49255 : -74.68635, 4.38339]
          : [-15.621, -101.6, 0],
      length: suffix ? 75 : 76.2,
      sockets: [],
    };
  }
  const sizes = suffix
    ? [225, 300, 375, 450, 500, 525, 600, 700, 750, 825, 900, 1125, 1200]
    : ['09', 12, 15, 18, 20, 21, 24, 28, 30, 33, 36, 45, 48];
  for (const size of sizes) {
    const length = suffix ? size : size * 25.4;
    posts['XE25L' + size + suffix] = {
      kind: 'riser',
      name: 'Square construction rail',
      length,
      base: thread,
      origin: [0, 0, -length / 2],
      rotateX: -90,
      sockets: [{ x: 0, y: length, z: 0, type: thread, label: 'Center' }],
    };
  }
}

for (const suffix of ['', '/M']) {
  const thread = suffix ? 'M6' : '1/4-20';
  for (const [code, bottom, height, stud] of [
    ['AV1', -17.4, 25.4, true],
    ['AV2', -17.4, 25.4, true],
    ['AV4', -16.4, 25.4],
    ['AV5', -16.4, 25.4],
    ['AV6', -16.4, 25.4],
    ['BMF1', 0, suffix ? 17 : 22.6375],
    ['BMF4', 0, suffix ? 17 : 22.6375],
  ]) {
    const top = stud ? { type: 'stud', thread, fixed: true } : { type: thread };
    posts[code + suffix] = {
      name: 'Mounting foot',
      kind: 'riser',
      origin: [0, bottom, 0],
      length: height,
      sockets: [{ ...top, x: 0, y: height, z: 0, label: thread + (stud ? ' stud' : ' tap') }],
    };
  }
}
