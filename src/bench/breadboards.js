// Solid boards measured in nominal grid intervals. The mounting counterbores
// are one pitch from each edge. Some boards have a fifth in the center.
// Code, columns, rows, center bolt, grid, optional STEP base origin.
export const breadboards = {};
for (const [code, cols, rows, center, grid, origin] of [
  ['MB1012', 12, 10, false],
  ['MB1012U', 12, 10, false],
  ['MB1015/M', 6, 4, false],
  ['MB1015S/M', 6, 4, false, 'normal', [7.36271, -13.1155, 0.71118]],
  ['MB1015U/M', 6, 4, false],
  ['MB1030/M', 12, 4, false],
  ['MB1060/M', 24, 4, true, 'double'],
  ['MB1090/M', 36, 4, true, 'double'],
  ['MB10S/M', 4, 4, false, 'normal', [-3.9679, 1.24818, -3.06828]],
  ['MB12', 12, 12, false],
  ['MB1218', 18, 12, true],
  ['MB1218A', 18, 12, false, 'access'],
  ['MB1218U', 18, 12, true],
  ['MB1224', 24, 12, true],
  ['MB1224U', 24, 12, true],
  ['MB1236', 36, 12, true],
  ['MB1248', 48, 12, true],
  ['MB12D', 12, 12, false, 'double'],
  ['MB12U', 12, 12, false],
  ['MB1456', 56, 14, true],
  ['MB15120/M', 48, 6, true],
  ['MB1515/M', 6, 6, false],
  ['MB1515U/M', 6, 6, false],
  ['MB1530/M', 12, 6, false, 'double'],
  ['MB1530F/M', 12, 6, false],
  ['MB1545/M', 18, 6, true],
  ['MB1560/M', 24, 6, true],
  ['MB1590/M', 36, 6, true],
  ['MB15S/M', 6, 6, false, 'normal', [-0.98632, -4.78873, -0.54024]],
  ['MB18', 18, 18, true],
  ['MB1824', 24, 18, true],
  ['MB1824A', 24, 18, false, 'access'],
  ['MB1824U', 24, 18, true],
  ['MB1830', 30, 18, true],
  ['MB1836', 36, 18, true],
  ['MB2020/M', 8, 8, false],
  ['MB2020U/M', 8, 8, false],
  ['MB2025/M', 10, 8, false],
  ['MB2025U/M', 10, 8, false],
  ['MB2060/M', 24, 8, true, 'double'],
  ['MB2090/M', 36, 8, true, 'double'],
  ['MB2424', 24, 24, true],
  ['MB2436', 36, 24, true],
  ['MB2448', 48, 24, true],
  ['MB2530/M', 12, 10, false],
  ['MB2530U/M', 12, 10, false],
  ['MB30', 30, 30, true],
  ['MB30120/M', 48, 12, true],
  ['MB3030/M', 12, 12, false],
  ['MB3030D/M', 12, 12, false, 'double'],
  ['MB3030U/M', 12, 12, false],
  ['MB3045/M', 18, 12, true],
  ['MB3045A/M', 18, 12, false, 'access'],
  ['MB3045U/M', 18, 12, true],
  ['MB3060/M', 24, 12, true],
  ['MB3060U/M', 24, 12, true],
  ['MB3090/M', 36, 12, true],
  ['MB35115/M', 46, 14, true],
  ['MB4', 6, 4, false],
  ['MB412', 12, 4, false],
  ['MB424', 24, 4, true, 'double'],
  ['MB436', 36, 4, true, 'double'],
  ['MB4545/M', 18, 18, true],
  ['MB4560/M', 24, 18, true],
  ['MB4560A/M', 24, 18, false, 'access'],
  ['MB4560U/M', 24, 18, true],
  ['MB4575/M', 30, 18, true],
  ['MB4590/M', 36, 18, true],
  ['MB46S', 6, 4, false, 'normal', [4.16634, -7.07859, -1.70352]],
  ['MB4S', 4, 4, false, 'normal', [5.85247, -19.98508, 6.1752]],
  ['MB4U', 4, 4, false],
  ['MB6', 6, 6, false],
  ['MB60120/M', 48, 24, true],
  ['MB6060/M', 24, 24, true],
  ['MB6090/M', 36, 24, true],
  ['MB612F', 12, 6, false],
  ['MB618', 18, 6, true],
  ['MB624', 24, 6, true],
  ['MB636', 36, 6, true],
  ['MB648', 48, 6, true],
  ['MB6S', 6, 6, false, 'normal', [17.22869, -7.7031, -8.17207]],
  ['MB6U', 6, 6, false],
  ['MB7575/M', 30, 30, true],
  ['MB8', 8, 8, false],
  ['MB810', 10, 8, false],
  ['MB810U', 10, 8, false],
  ['MB824', 24, 8, true, 'double'],
  ['MB836', 36, 8, true, 'double'],
  ['MB8U', 8, 8, false],
  ['MSB1015/M', 6, 4, false, 'multi'],
  ['MSB12', 12, 12, true, 'multi'],
  ['MSB1218', 18, 12, true, 'multi'],
  ['MSB15/M', 6, 6, false, 'multi'],
  ['MSB23', 3, 2, false, 'multi', [3.93956, 2.21117, -6.81666]],
  ['MSB30/M', 12, 12, true, 'multi'],
  ['MSB3045/M', 18, 12, true, 'multi'],
  ['MSB34', 4, 3, false, 'multi', [18.16269, -9.44631, -6.40209]],
  ['MSB36', 6, 3, false, 'multi', [-10.87412, -3.08823, 4.60065]],
  ['MSB46', 6, 4, false, 'multi'],
  ['MSB5075/M', 3, 2, false, 'multi', [-4.76342, -11.94434, 7.39282]],
  ['MSB6', 6, 6, false, 'multi'],
  ['MSB7510/M', 4, 3, false, 'multi', [13.49126, -14.2342, -0.68422]],
  ['MSB7515/M', 6, 3, false, 'multi', [4.1529, -10.67825, 1.82764]],
]) {
  const metric = code.endsWith('/M');
  const pitch = metric ? 25 : 25.4;
  const width = cols * pitch,
    length = rows * pitch;
  const large = metric ? 'M6' : '1/4-20';
  const small = metric ? 'M4' : '8-32';
  const y = grid === 'multi' ? 9.525 : 12.7;
  const corners = [];
  for (const x of new Set([2 - cols, cols - 2]))
    for (const z of new Set([2 - rows, rows - 2])) corners.push([x, z]);
  if (center) corners.push([0, 0]);
  const sockets = [];
  // Walk the half-pitch grid. Exclude all counterbores and clearance windows.
  const window = grid === 'access' ? (cols === 24 ? 3 : 1) : -1;
  for (let i = 1 - cols; i < cols; i++)
    for (let j = 1 - rows; j < rows; j++) {
      if (
        Math.max(Math.abs(i), Math.abs(j)) <= window ||
        corners.some(([x, z]) => i === x && j === z)
      )
        continue;
      const primary = i % 2 && j % 2;
      if (!primary && grid !== 'multi' && !(grid === 'double' && !(i % 2 || j % 2))) continue;
      const x = (i * pitch) / 2,
        z = (j * pitch) / 2;
      const type = primary || grid === 'double' ? large : small;
      sockets.push({ x, y, z, type, label: [+x.toFixed(2), +(-z).toFixed(2)].join(', ') + ' mm' });
    }
  breadboards[code] = {
    kind: 'breadboard',
    name: Math.round(width) + ' × ' + Math.round(length) + ' mm breadboard',
    width,
    length,
    pitch,
    origin: origin ?? [0, grid === 'multi' ? -y / 2 : 0, 0],
    sockets,
    deckHoles: metric ? corners.map(([x, z]) => [(x * pitch) / 2, (z * pitch) / 2]) : undefined,
  };
}
