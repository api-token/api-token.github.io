// Local STEP datums in mm. Normalize the tube axis to +X with the external
// thread on the left. Length excludes the 2.032 or 3.048 mm projecting nose.
// M-series barrels have internal threads at both ends.
export const axialParts = {};
const diameters = {
  SM05: 17.78,
  SM1: 30.48,
  'SM1.5': 43.18,
  SM30: 35.0012,
  SM2: 55.88,
  SM3: 81.28,
};

export function end(thread, x, y, male = false) {
  return {
    type: 'thread',
    thread,
    male,
    x,
    y,
    z: 0,
    label: (x > 0 ? 'Front' : 'Rear') + ' · ' + thread + (male ? ' external' : ' internal'),
  };
}

// Code, shoulder-to-face length, rotation about Y, center of the barrel.
for (const [code, length, yaw, origin] of [
  ['SM05L03', 8.382, -90, [0, 0, -4.191]],
  ['SM05L03V', 8.382, 0, [4.85512, -6.7655, 2.53639]],
  ['SM05L05', 13.462, -90, [0, 0, -6.731]],
  ['SM05L05V', 13.462, 0, [-18.04555, -3.22662, 12.2165]],
  ['SM05L10', 26.162, 0, [-13.081, 0, 0]],
  ['SM05L10V', 26.162, 0, [-3.59028, 3.43479, 0.06268]],
  ['SM05L15', 38.862, 0, [-19.431, 0, 0]],
  ['SM05L15V', 38.862, 0, [-19.431, 0, 0]],
  ['SM05L20', 51.562, -90, [0, 0, -27.813]],
  ['SM05L20C', 51.562, -90, [0, 0, -1.016]],
  ['SM05L20V', 51.562, 0, [-25.781, 0, 0]],
  ['SM05L30', 76.962, -90, [0, 0, -40.513]],
  ['SM05L30C', 76.962, -90, [0, 0, -38.481]],
  ['SM05M05', 12.7, 0, [-6.35, 0, 0]],
  ['SM05M10', 25.4, 0, [-12.7, 0, 0]],
  ['SM05M15', 38.1, 0, [-19.05, 0, 0]],
  ['SM05M20', 50.8, 0, [-25.4, 0, 0]],
  ['SM05M25', 63.5, 0, [21.19514, 1.3531, -12.10366]],
  ['SM05M30', 76.2, 0, [-38.1, 0, 0]],
  ['SM1.5L03', 8.382, 90, [8.22634, -2.18578, -1.33194]],
  ['SM1.5L05', 13.462, 90, [27.02734, -4.89198, -9.41442]],
  ['SM1.5L10', 26.162, 90, [-19.05164, -2.18578, 13.06228]],
  ['SM1.5L20', 51.562, 90, [21.51547, -10.51254, -2.68735]],
  ['SM1E60', 152.4, -90, [0, 0, -1.524]],
  ['SM1L03', 8.382, 0, [-4.191, 0, 0]],
  ['SM1L03V', 8.382, 0, [-10.35009, 0.86478, 5.67828]],
  ['SM1L05', 13.462, 0, [-6.731, 0, 0]],
  ['SM1L05V', 13.462, 0, [-32.61496, -8.64778, 24.03457]],
  ['SM1L10', 26.162, 0, [-13.081, 0, 0]],
  ['SM1L10C', 26.162, -90, [0, 0, 13.081]],
  ['SM1L10V', 26.162, 0, [-30.76255, -1.72956, 18.35707]],
  ['SM1L15', 38.862, 0, [6.54289, 27.85446, 33.71105]],
  ['SM1L15C', 38.862, -90, [-11.15773, -1.47224, 7.94674]],
  ['SM1L20', 51.562, 0, [-25.781, 0, 0]],
  ['SM1L20C', 51.562, -90, [0, 0, 25.781]],
  ['SM1L25', 64.262, 0, [23.52901, 33.90404, 54.14278]],
  ['SM1L25C', 64.262, -90, [-11.15773, -1.47224, 7.94674]],
  ['SM1L30', 76.962, 0, [-38.481, 0, 0]],
  ['SM1L30C', 76.962, -90, [0, 0, -38.481]],
  ['SM1L35', 89.662, 0, [30.66834, 50.90917, 72.32748]],
  ['SM1L35C', 89.662, -90, [-11.15773, -1.47224, 7.94674]],
  ['SM1L40', 102.362, -90, [1.9038, 2.09184, -3.94977]],
  ['SM1L40C', 102.362, -90, [-11.15773, -1.47224, 7.94674]],
  ['SM1M05', 12.7, 90, [0, 0, 6.35]],
  ['SM1M10', 25.4, 90, [0, 0, 12.7]],
  ['SM1M15', 38.1, 90, [-1.36049, 23.96878, 34.68978]],
  ['SM1M20', 50.8, 90, [0, 0, 25.4]],
  ['SM1M25', 63.5, 0, [42.90736, 17.22782, 16.5497]],
  ['SM1M30', 76.2, 90, [0, 0, 38.1]],
  ['SM1M35', 88.9, 90, [16.1785, 49.01333, 75.42993]],
  ['SM1S10', 25.4, 0, [0, 0, 0]],
  ['SM1S15', 38.1, 0, [11.47084, 21.25919, 37.80263]],
  ['SM1S20', 50.8, 0, [0, 0, 0]],
  ['SM1S25', 63.5, 0, [15.16368, 31.37855, 62.48159]],
  ['SM1S30', 76.2, 0, [0, 0, 0]],
  ['SM1S35', 88.9, 0, [35.09689, 41.72225, 78.44082]],
  ['SM2E60', 152.4, 90, [0, 0, 0]],
  ['SM2L03', 8.382, -90, [0, 0, -1.524]],
  ['SM2L04', 11.811, -90, [0, 0, -21.3995]],
  ['SM2L05', 13.462, -90, [0, 0, -1.524]],
  ['SM2L10', 26.162, -90, [0, 0, -1.524]],
  ['SM2L15', 38.862, -90, [0, 0, 0.508]],
  ['SM2L20', 51.562, -90, [0, 0, -1.524]],
  ['SM2L20C', 51.562, -90, [0, 0, 0.381]],
  ['SM2L27', 69.342, -90, [0, 0, 7.366]],
  ['SM2L30', 76.962, -90, [0, 0, -1.524]],
  ['SM2L30C', 76.962, -90, [0, 0, -38.481]],
  ['SM2L32', 82.169, -90, [0, 0, 13.7795]],
  ['SM2L39', 100.584, 90, [0, 0, -22.987]],
  ['SM2L40', 102.362, -90, [-9.80609, -3.14732, 5.78878]],
  ['SM2L60', 153.162, -90, [-3.48107, 4.40625, -2.68063]],
  ['SM2M05', 12.7, 90, [0, 0, 6.35]],
  ['SM2M10', 25.4, 90, [0, 0, 12.7]],
  ['SM2M15', 38.1, 90, [-12.33405, 7.25516, 1.57946]],
  ['SM2M20', 50.8, 90, [0, 0, 25.4]],
  ['SM2M25', 63.5, 90, [11.95033, -7.80635, -1.00251]],
  ['SM2M30', 76.2, 90, [0, 0, 38.1]],
  ['SM2M35', 88.9, 90, [11.95033, -7.80635, 11.69749]],
  ['SM30L03', 8.382, 0, [7.239, 0, 0]],
  ['SM30L05', 13.462, 0, [9.779, 0, 0]],
  ['SM30L10', 26.162, 0, [16.129, 0, 0]],
  ['SM30L20', 51.562, 0, [28.829, 0, 0]],
  ['SM30L30', 76.962, 0, [41.529, 0, 0]],
  ['SM3L05', 13.462, -90, [0, 0, -1.524]],
  ['SM3L10', 26.162, -90, [0, 0, -1.524]],
  ['SM3L20', 51.562, -90, [0, 0, -1.524]],
  ['SM3L30', 76.962, -90, [9.51296, 9.02232, -12.67349]],
  ['SM3L40', 102.362, -90, [-22.01716, 7.97321, 4.67727]],
  ['SM3L60', 153.162, -90, [-17.1676, 16.15624, -3.4412]],
]) {
  const [, thread, series] = code.match(/^(SM[.0-9]+)([ELMS])/);
  const diameter = diameters[thread] + (code.endsWith('C') ? 3.81 : 0);
  axialParts[code] = {
    kind: 'tube',
    name: thread + ' empty tube',
    ...(series === 'L' && thread === 'SM1' && { clearDepth: length - 1.524 }),
    diameter,
    length,
    thread,
    origin,
    sleeved: code.endsWith('C'),
    rest: diameter / 2,
    rotationXYZ: [0, yaw, 0],
    sockets: [
      end(thread, -length / 2, 0, series !== 'M'),
      end(thread, length / 2, 0, series === 'S'),
    ],
  };
}

// Five-pack models contain a single barrel with the same datum as the loose tube.
for (const code of ['SM1L03', 'SM1L05', 'SM1L10', 'SM1L20'])
  axialParts[code + '-P5'] = axialParts[code];

// The rear lip of a terminal tube is unthreaded.
for (const [code, length] of [
  ['SM1L05E', 13.716],
  ['SM1L10E', 26.416],
]) {
  axialParts[code] = {
    kind: 'tube',
    name: 'SM1 terminal tube',
    diameter: diameters.SM1,
    length,
    thread: 'SM1',
    origin: [0, 0, -length / 2],
    rest: diameters.SM1 / 2,
    rotationXYZ: [0, 90, 0],
    sockets: [end('SM1', length / 2, 0)],
  };
}

// Rod datums are at the start of the full-diameter shaft, excluding the
// removable studs. The pack STEP contains just one of the four rods.
for (const [code, length, origin, rotationXYZ] of [
  ['ER025', 6.35, [0, 0, -3.175]],
  ['ER05', 12.7, [-1.06592, -3.86406, -1.12644]],
  ['ER05-P4', 12.7, [688.17638, 840.65845, 1268.48527]],
  ['ER1', 25.4, [-1.06592, -10.21406, -1.12644]],
  ['ER1-P4', 25.4, [697.98242, 876.21609, 1234.83933]],
  ['ER1.5', 38.1, [0, -19.05, 0]],
  ['ER1.5-P4', 38.1, [660.66553, 875.75307, 1250.53142]],
  ['ER10', 254.0, [-1.06592, -124.51406, -1.12644]],
  ['ER12', 304.8, [-1.06592, -149.91406, -1.12644]],
  ['ER18', 457.2, [-1.06592, -226.11406, -1.12644]],
  ['ER2', 50.8, [-1.06592, -22.91406, -1.12644]],
  ['ER2-P4', 50.8, [603.37725, 838.7606, 1301.5797]],
  ['ER24', 609.6, [-41.9156, -284.16511, 8.09925]],
  ['ER3', 76.2, [-1.06592, -35.61406, -1.12644]],
  ['ER3-P4', 76.2, [700.97694, 814.58854, 1257.87162]],
  ['ER4', 101.6, [-1.06592, -48.31406, -1.12644]],
  ['ER4E', 101.6, [-22.66249, -40.51875, 4.97376]],
  ['ER4-P4', 101.6, [744.48839, 832.22912, 1214.29829]],
  ['ER6', 152.4, [-1.06592, -73.71406, -1.12644]],
  ['ER6E', 152.4, [-22.66249, -65.91875, 4.97376]],
  ['ER6-P4', 152.4, [696.00392, 758.67666, 1272.59695]],
  ['ER8', 203.2, [-1.06592, -99.11406, -1.12644]],
  ['ER8-P4', 203.2, [-1.06592, -99.11406, -1.12644]],
  // The spacers have straight 6 mm shafts. Stop at the ER90C's flat tab.
  ['ER90A', 28.72994, [-11.86223, -19.10377, 9.47901]],
  ['ER90C', 21.844, [0, -14.1986, 0]],
  ['ER90L', 58.73, [0, 0, 0], [0, 0, 0]],
  ['SR025', 6.35, [0, 0, -3.175]],
  ['SR05', 12.7, [0, 0, -6.35]],
  ['SR05-P4', 12.7, [0, 0, -6.35]],
  ['SR1', 25.4, [0, 0, -12.7]],
  ['SR1-P4', 25.4, [0, 0, -12.7]],
  ['SR1.5', 38.1, [0, 0, -19.05]],
  ['SR1.5-P4', 38.1, [0, 0, -19.05]],
  ['SR2', 50.8, [0, 0, -25.4]],
  ['SR2-P4', 50.8, [0, 0, -25.4]],
  ['SR3', 76.2, [0, 0, -38.1]],
  ['SR3-P4', 76.2, [0, 0, -38.1]],
  ['SR4', 101.6, [0, 0, -50.8]],
  ['SR4E', 101.6, [-50.67988, 12.95347, -64.52644]],
  ['SR4-P4', 101.6, [0, 0, -50.8]],
  ['SR6', 152.4, [0, 0, -76.2]],
  ['SR6E', 152.4, [-82.29794, -9.38934, -120.12731]],
  ['SR8', 203.2, [0, 0, -101.6]],
]) {
  const rod = code.slice(0, 2);
  const pack = code.endsWith('-P4');
  axialParts[code] = {
    kind: 'rod',
    name: rod + ' cage rod' + (pack ? 's (4)' : ''),
    rod,
    pack,
    origin,
    length,
    rest: rod === 'ER' ? 3 : 2,
    rotationXYZ:
      rotationXYZ ??
      ((rod === 'SR' && !code.endsWith('E')) || code === 'ER025' ? [0, 90, 0] : [0, 0, -90]),
    sockets: [],
  };
}

// Couplers and thread converters. Use the bearing faces of the shoulders or
// lock rings in the supplied position. A '+' denotes an external thread.
for (const [code, left, right, length, diameter, origin, rotationXYZ] of [
  ['SM05T1', 'SM05', 'SM05', 7.112, 17.78, [-3.556, 0, 0], [0, 0, 0]],
  ['SM1T1', 'SM1', 'SM1', 7.366, 30.48, [0, 0, -3.683]],
  ['SM2T1', 'SM2', 'SM2', 7.112, 55.88, [0, 0, -3.556]],
  ['SM3T1', 'SM3', 'SM3', 7.112, 81.28, [0, 0, 0], [0, 0, -90]],
  ['SM05T2', '+SM05', '+SM05', 9.144, 19.05, [0, 0, 0], [0, 0, -90]],
  ['SM05T10', '+SM05', '+SM05', 12.954, 19.05, [0, 0, -0.127]],
  ['SM05T20', '+SM05', '+SM05', 18.288, 19.05, [0, 0, 0]],
  ['SM1T2', '+SM1', '+SM1', 9.144, 31.75, [0, 0, -6.35]],
  ['SM1T4', '+SM1', '+SM1', 5.59405, 31.75, [0, 6.092975, 0], [0, 0, -90]],
  ['SM1T10', '+SM1', '+SM1', 20.32, 31.75, [0, 0, 12.7]],
  ['SM1T20', '+SM1', '+SM1', 45.72, 31.75, [0, 0, 25.4]],
  ['SM1T30', '+SM1', '+SM1', 38.1, 31.75, [0, 0, 38.1]],
  ['SM1T40', '+SM1', '+SM1', 36.6776, 31.75, [0, 0, 0]],
  ['SM2T2', '+SM2', '+SM2', 6.858, 57.15, [0, 1.21395, 0], [0, 0, -90]],
  ['SM2T10', '+SM2', '+SM2', 12.7, 57.15, [0, 0, 12.7]],
  ['SM2T20', '+SM2', '+SM2', 25.4, 57.15, [-1.27819, 4.70498, -2.52201]],
  ['SM1CFF', 'SM1', 'SM1', 15.26182, 50.8, [0, 0, 0], [0, 0, 0]],
  ['SM1CMF', '+SM1', 'SM1', 15.26182, 50.8, [0, 0, 0], [0, 0, 0]],
  ['SM1CMM', '+SM1', '+SM1', 15.26182, 50.8, [0, 0, 0], [0, 0, 0]],
  // Adjustable tubes seat against the supplied lock nut, outside the slip-fit barrel.
  ['SM05V05', '+SM05', 'SM05', 21.59, 19.05, [0.13844, 0.07999, 1.0789], [0, 0, 0]],
  ['SM05V05V', '+SM05', 'SM05', 21.209, 19.05, [17.902, -10.09621, -1.24731], [0, 0, 0]],
  ['SM05V10', '+SM05', 'SM05', 26.162, 19.05, [-13.081, 0, 0], [0, 0, 0]],
  ['SM1V05', '+SM1', 'SM1', 21.209, 31.75, [15.5575, 15.24, 15.24], [0, 0, 0]],
  ['SM1V10', '+SM1', 'SM1', 27.559, 31.75, [0, 0.396875, -13.7795]],
  ['SM1V10V', '+SM1', 'SM1', 27.559, 31.75, [-0.51937, -9.08017, 9.550625], [0, 0, 0]],
  ['SM1V15', '+SM1', 'SM1', 32.512, 31.75, [-16.256, 0, 0], [0, 0, 0]],
  ['SM1.5V05', '+SM1.5', 'SM1.5', 24.892, 44.45, [15.75626, -7.45154, 3.7848], [0, 0, 0]],
  ['SM1.5V10', '+SM1.5', 'SM1.5', 24.892, 44.45, [15.75626, -7.45154, 3.7848], [0, 0, 0]],
  ['SM1.5V15', '+SM1.5', 'SM1.5', 24.892, 44.45, [15.75626, -7.45154, 3.7848], [0, 0, 0]],
  ['SM2V05', '+SM2', 'SM2', 20.76036, 57.15, [-51.4548, 34.88882, 4.87424], [0, 0, 0]],
  ['SM2V10', '+SM2', 'SM2', 26.14807, 57.15, [-15.200465, 29.4713, -8.6468], [0, 0, 0]],
  ['SM2V15', '+SM2', 'SM2', 33.29948, 57.15, [-19.51562, 34.02201, -7.99749], [0, 0, 0]],
  ['SM05A3', '+SM1', '+SM05', 2.54, 30.48, [0, 0, 0]],
  ['SM1A71', '+SM2', '+SM1', 3.175, 57.08166, [21.34637, 40.91538, 36.23476]],
  ['SM1A1', 'SM1', '+SM05', 4.318, 30.48, [0, 0, -2.159]],
  ['SM1A2', '+SM1', 'SM2', 4.318, 55.88, [-2.159, 0, 0], [0, 0, 0]],
  ['SM1A15', 'SM1', '+SM30', 4.318, 35.0012, [0, 0, -2.159]],
  ['SM1A16', 'SM30', '+SM1', 4.318, 35.0012, [0, 0, -2.159]],
  ['SM1A68', 'SM1', '+SM1.5', 4.318, 43.18, [29.08573, -7.03609, -12.09193]],
  ['SM1A69', 'SM1.5', '+SM1', 4.318, 43.18, [28.99026, -2.78788, -14.92772]],
  ['SM2A12', '+SM30', 'SM2', 4.318, 55.88, [-5.84193, 4.70869, 0.68789], [0, 0, 0]],
  ['SM2A58', 'SM2', '+SM1.5', 4.318, 55.88, [13.33288, 5.1775, -12.0771]],
  ['SM3A1', 'SM3', '+SM1', 4.318, 81.28, [0, 0, -2.159]],
  ['SM3A2', 'SM3', '+SM2', 4.318, 81.28, [0, 0, -2.159]],
  // Opposed ports on the same axis. The cube's tapped rod ends cannot
  // take through rods, and the iris has recessed SM1 seats on both sides.
  ['C4W', 'SM1', 'SM1', 50.8, 50.8, [0, 0, 0]],
  ['SC6W', 'SM05', 'SM05', 24.9936, 24.9936, [1.7089, -0.65437, -0.45719]],
  ['LB2C', 'SM2', 'SM2', 7.62, 76.2, [0, -3.81, 0], [0, 0, -90]],
  ['SM3A95', 'SM3', 'SM3', 15.7, 100, [5.66249, -11.93598, 5.12111]],
  ['ELL15', 'SM1', 'SM1', 16.43799, 66, [0.00086, -0.022445, -0.00009], [0, 0, -90]],
]) {
  const face = (thread, x) => end(thread.replace('+', ''), x, 0, thread.startsWith('+'));
  axialParts[code] = {
    kind: 'tube',
    name: 'Threaded tube adapter',
    length,
    diameter,
    rest: diameter / 2,
    origin,
    rotationXYZ: rotationXYZ ?? [0, 90, 0],
    sockets: [face(left, -length / 2), face(right, length / 2)],
  };
}

for (const code of ['ELL15K', 'ELL15Z', 'ELL15ZK']) axialParts[code] = axialParts.ELL15;

// Only the exposed SM port is available. The right-angle adapters have
// blind rod bores. The B2C is too thin for two opposing tube noses.
for (const [code, thread, length, diameter, origin, rotationXYZ, male = false] of [
  ['B2C', 'SM1', 5.588, 50.8, [0, 0, 2.794], [0, 90, 0]],
  ['CP30', 'SM1', 20.574, 50.8, [0, 0, 0.508], [0, 90, 0]],
  ['CP30Q', 'SM1', 20.46678, 40.64, [-6.25706, 5.72465, -0.58748], [0, 90, 0]],
  ['LCP60', 'SM2', 21.59, 79.375, [-40.02711, 1.74241, 19.93799], [0, 90, 0]],
  ['SM2B2', 'SM2', 5.08, 55.88, [-24.77835, 15.35201, 4.37085], [0, 0, -90], true],
  ['SM2A21', 'SM2', 8, 50.8, [0, 0, -8], [0, -90, 0], true],
  ['SM2CEFM', 'SM2', 16.179, 65, [0, 0, -8.0895], [0, -90, 0], true],
]) {
  axialParts[code] = {
    kind: 'tube',
    name: thread + ' adapter',
    thread,
    sleeved: true,
    length,
    diameter,
    rest: diameter / 2,
    origin,
    rotationXYZ,
    sockets: [end(thread, (male ? -length : length) / 2, 0, male)],
  };
}

for (const [code, yaw, shoulder, projection] of [
  ['SM05FC', 90, [0, 0, -0.5715], 5.08],
  ['SM1FC', 90, [0, 0, -0.5715], 5.08],
  ['SM05FC2', 90, [8.48403, 1.97761, -6.68919], 5.08],
  ['SM1FC2', 90, [7.19531, 1.97761, -6.00915], 5.08],
  ['SM1FCV', 90, [9.77078, 13.59873, 18.68304], 5.715],
  ['SM05FCZ', 90, [0, 0, -2.0193], 5.6982],
  ['SM1FCZ', 90, [0, 0, -2.0193], 5.6982],
  ['SM05SC', 90, [-25.27135, 15.16281, -4.5], 13.8],
  ['SM1SC1', 90, [-25.27135, 15.16281, -4.6], 13.9],
  ['SM05ST', 0, [0, 0, 0], 12.2344],
  ['SM1ST', 180, [-2.54, 0, 0], 12.2344],
]) {
  const thread = code.startsWith('SM05') ? 'SM05' : 'SM1';
  const diameter = thread === 'SM05' ? 13.59 : 26.289;
  const origin = [...shoulder];
  origin[yaw === 90 ? 2 : 0] += ((yaw === 180 ? -1 : 1) * projection) / 2;
  axialParts[code] = {
    kind: 'tube',
    name: 'Threaded fiber adapter',
    thread,
    origin,
    rotationXYZ: [0, yaw, 0],
    length: projection,
    sleeved: true,
    diameter,
    rest: diameter / 2,
    sockets: [end(thread, -projection / 2, 0, true)],
  };
}

// The SM1 flange threads fully into the parent. Two setscrews in the
// Ø17.78 mm nose clamp a Ø11 mm housing. STEP axis is Y with the nose at -Y.
axialParts.AD11F = {
  kind: 'tube',
  name: 'SM1 adapter for Ø11 mm housings',
  thread: 'SM1',
  sleeved: true,
  origin: [0, 0, 0],
  rotationXYZ: [-90, 0, 90],
  diameter: 26.289,
  rest: 13.1445,
  length: 14.986,
  sockets: [
    end('SM1', -2.413, 0, true),
    {
      type: 'tubeClamp',
      thread: 'Ø11',
      width: 9.906,
      x: 2.54,
      y: 0,
      z: 0,
      label: 'Front · Ø11 mm setscrew clamp',
    },
  ],
};

// The housing is the optic. The beam leaves the front face along +X.
axialParts.CPS635R = {
  kind: 'tube',
  name: 'Collimated laser diode module',
  head: 'laser',
  thread: 'Ø11',
  diameter: 11,
  length: 58,
  rest: 5.5,
  center: 0,
  faceOffset: 29,
  sockets: [],
};

// SM1 internal threads at both faces of the Ø40.64 × 11.43 mm housing. STEP
// axis is Z. The leaves are 2.057 mm ahead of the housing center.
axialParts.SM1D25 = {
  kind: 'tube',
  name: 'SM1 lever-actuated iris',
  head: 'iris',
  origin: [0, 27.91805, -38.21469],
  rotationXYZ: [0, 90, 0],
  diameter: 40.64,
  rest: 20.32,
  length: 11.43,
  center: 0,
  faceOffset: 2.057,
  sockets: [end('SM1', -5.715, 0), end('SM1', 5.715, 0)],
};

axialParts['SM1F1-250'] = {
  kind: 'tube',
  name: 'SM1 fiber clamp',
  thread: 'SM1',
  sleeved: true,
  origin: [0, 0, 1.397],
  rotationXYZ: [0, -90, 0],
  diameter: 31.75,
  rest: 15.875,
  length: 2.794,
  projection: 22.606,
  sockets: [end('SM1', -1.397, 0, true)],
};

axialParts.SHC1 = {
  kind: 'tube',
  name: 'Shutter adapter enclosure',
  thread: 'SM2',
  sleeved: true,
  origin: [-69.50666, 43.1486, 1.1751],
  rotationXYZ: [0, 0, -90],
  diameter: 66.04,
  rest: 33.02,
  length: 18.828,
  sockets: [end('SM2', -9.414, 0, true), end('SM2', 9.414, 0, true)],
};
for (const suffix of ['', '/M']) {
  for (const [code, z, diameter] of [
    ['VFA338B', 7.62, 115.92012],
    ['VFA450B', 0.635, 151.20468],
  ]) {
    axialParts[code + suffix] = {
      kind: 'tube',
      name: 'Vacuum flange cage adapter',
      thread: 'SM2',
      sleeved: true,
      origin: [0, 0, z],
      rotationXYZ: [0, 90, 0],
      length: 15.24,
      diameter,
      rest: diameter / 2,
      sockets: [end('SM2', 7.62, 0)],
    };
  }
}
