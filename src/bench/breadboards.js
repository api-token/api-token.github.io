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
  ['MB612', 12, 6, true, 'double', [0, -6.35, 0]],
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
  ['MBH1224', 24, 12, true, 'heavy'],
  ['MBH18', 18, 18, true, 'heavy'],
  ['MBH1824', 24, 18, true, 'heavy'],
  ['MBH3060/M', 24, 12, true, 'heavy'],
  ['MBH4545/M', 18, 18, true, 'heavy'],
  ['MBH4560/M', 24, 18, true, 'heavy'],
  ['MBH6060/M', 24, 24, true, 'heavy'],
  ['MBR12', 12, 12, false, 'round'],
  ['MBR12U', 12, 12, false, 'round'],
  ['MBR150/M', 6, 6, false, 'round'],
  ['MBR150U/M', 6, 6, false, 'round'],
  ['MBR300/M', 12, 12, false, 'round'],
  ['MBR300U/M', 12, 12, false, 'round'],
  ['MBR6', 6, 6, false, 'round'],
  ['MBR6U', 6, 6, false, 'round'],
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
  const y = grid === 'multi' ? 9.525 : grid === 'heavy' ? 19.05 : 12.7;
  const round = grid === 'round';
  const corners = [];
  if (round) {
    for (const r of [2 - cols, cols - 2]) corners.push([r, 0], [0, r]);
  } else {
    for (const x of new Set([2 - cols, cols - 2]))
      for (const z of new Set([2 - rows, rows - 2])) corners.push([x, z]);
  }
  if (center) corners.push([0, 0]);
  const sockets = [];
  // Walk the half-pitch grid. Exclude all counterbores and clearance windows.
  const window = grid === 'access' ? (cols === 24 ? 3 : 1) : -1;
  for (let i = 1 - cols; i < cols; i++)
    for (let j = 1 - rows; j < rows; j++) {
      if (
        (round && i * i + j * j > (cols === 6 ? 26 : 130)) ||
        Math.max(Math.abs(i), Math.abs(j)) <= window ||
        corners.some(([x, z]) => i === x && j === z)
      )
        continue;
      const primary = i % 2 && j % 2;
      if (!primary && grid !== 'multi' && !((round || grid === 'double') && !(i % 2 || j % 2)))
        continue;
      const x = (i * pitch) / 2,
        z = (j * pitch) / 2;
      const type = primary || round || grid === 'double' ? large : small;
      sockets.push({ x, y, z, type, label: [+x.toFixed(2), +(-z).toFixed(2)].join(', ') + ' mm' });
    }
  breadboards[code] = {
    kind: 'breadboard',
    name: Math.round(width) + ' × ' + Math.round(length) + ' mm breadboard',
    width,
    length,
    pitch,
    ...(window > 0 && { accessRadius: ((window + 1) * pitch) / 2 }),
    origin: origin ?? [0, grid === 'multi' ? -y / 2 : 0, 0],
    sockets,
    deckHoles: metric ? corners.map(([x, z]) => [(x * pitch) / 2, (z * pitch) / 2]) : undefined,
  };
}

for (const [codes, pitch, width, length, thickness, cols, rows, origin, yaw] of [
  ['AHB60120A/M PBG60120A', 25, 1200, 600, 25, 48, 24, [597.5, -19, -297.5]],
  ['AHB6060A/M PBG6060A', 25, 600, 600, 25, 24, 24, [297.5, -19, -297.5]],
  ['AHB6060B/M', 25, 600, 600, 55, 24, 24, [297.5, -49, -297.5]],
  ['AHB6090A/M PBG6090A', 25, 900, 600, 25, 36, 24, [447.5, -19, -297.5]],
  ['AHB6090B/M', 25, 900, 600, 55, 36, 24, [447.5, -49, -297.5]],
  ['B60120A', 25, 1200, 600, 60, 48, 24, [600, 0, -300]],
  ['B60120AE', 25, 1200, 600, 58, 46, 22, [600, 0, -300]],
  ['B60120AX', 25, 1200, 600, 58, 48, 24, [0, -53, 0]],
  ['B60120B B60120N', 25, 1200, 600, 110, 48, 24, [600, 0, -300]],
  ['B6060A B6060L', 25, 600, 600, 60, 24, 24, [300, 0, -300]],
  ['B6060AE', 25, 600, 600, 58, 22, 22, [300, -53, -300]],
  ['B6060AX', 25, 600, 600, 58, 24, 24, [0, -53, 0]],
  ['B6090A B6090AN B6090L', 25, 900, 600, 60, 36, 24, [450, 0, -300]],
  ['B6090AE', 25, 900, 600, 58, 34, 22, [450, 0, -300]],
  ['B6090AX', 25, 900, 600, 58, 36, 24, [0, -53, 0]],
  ['B6090B B6090N', 25, 900, 600, 110, 36, 24, [450, 0, -300]],
  ['CMMP1212V', 12.7, 304.8, 304.8, 12.7, 21, 21, [152.4, 0, -152.4]],
  ['CMMP1818', 12.7, 457.2, 457.2, 12.7, 33, 33, [228.6, 0, -228.6]],
  ['PBG12102', 25.4, 609.6, 304.8, 55, 23, 11, [0, -42.5, 0]],
  ['PBG12103', 25.4, 914.4, 304.8, 55, 35, 11, [0, -42.5, 0]],
  ['PBG12118', 25.4, 609.6, 457.2, 55, 23, 17, [0, -42.5, 0]],
  ['PBG51505', 25, 600, 600, 25, 23, 23, [0, -12.5, 0]],
  ['PBG51506', 25, 900, 600, 25, 35, 23, [0, -12.5, 0]],
  ['PBG51507', 25, 1200, 600, 25, 47, 23, [0, -12.5, 0]],
  ['PBG52504', 25, 1200, 300, 55, 47, 11, [150, -49, -600], 90],
  ['PBG52505', 25, 600, 600, 55, 23, 23, [0, -42.5, 0]],
  ['PBG52506', 25, 900, 600, 55, 35, 23, [0, -42.5, 0]],
  ['PBG52507', 25, 1200, 600, 55, 47, 23, [300, -49, -600], 90],
  ['PBH11101 PBI11101', 25.4, 304.8, 304.8, 60, 9, 9, [152.4, -55, -152.4]],
  ['PBH11102 PBI11102', 25.4, 609.6, 304.8, 60, 21, 9, [152.4, -55, -304.8], 90],
  ['PBH11103 PBI11103', 25.4, 914.4, 304.8, 60, 33, 9, [152.4, -55, -457.2], 90],
  ['PBH11122', 25.4, 609.6, 457.2, 60.96, 21, 15, [228.6, 0, -304.8], 90],
  ['PBH51501', 25, 300, 300, 60, 9, 9, [150, -55, -150]],
  ['PBH51502', 25, 600, 300, 60, 21, 9, [150, -55, -300], 90],
  ['PBH51503', 25, 900, 300, 60, 33, 9, [150, -55, -450], 90],
  ['PBH51505', 25, 600, 600, 60, 21, 21, [300, -55, -300]],
  ['PBH51506', 25, 900, 600, 60, 33, 21, [300, -55, -450], 90],
  ['PBH51507', 25, 1200, 600, 60, 45, 21, [300, -55, -600], 90],
  ['PBH51528', 25, 600, 450, 60, 21, 15, [225, -55, -300], 90],
  ['PBI11122', 25.4, 609.6, 457.2, 60, 21, 15, [228.6, -55, -304.8], 90],
  ['AHB1212F PBG1212F', 25.4, 304.8, 304.8, 25, 12, 12, [149.9, -19, -149.9]],
  ['AHB1218F PBG1218F', 25.4, 457.2, 304.8, 25, 18, 12, [226.1, -19, -149.9]],
  ['AHB1224F PBG1224F', 25.4, 609.6, 304.8, 25, 24, 12, [302.3, -19, -149.9]],
  ['AHB1224G', 25.4, 609.6, 304.8, 55, 24, 12, [302.3, -49, -149.9]],
  ['AHB1236F PBG1236F', 25.4, 914.4, 304.8, 25, 36, 12, [454.7, -19, -149.9]],
  ['AHB1236G', 25.4, 914.4, 304.8, 55, 36, 12, [454.7, -49, -149.9]],
  ['AHB1818F PBG1818F', 25.4, 457.2, 457.2, 25, 18, 18, [226.1, -19, -226.1]],
  ['AHB1824F PBG1824F', 25.4, 609.6, 457.2, 25, 24, 18, [302.3, -19, -226.1]],
  ['AHB1824G', 25.4, 609.6, 457.2, 55, 24, 18, [302.3, -49, -226.1]],
  ['AHB3030A/M PBG3030A', 25, 300, 300, 25, 12, 12, [147.5, -19, -147.5]],
  ['AHB4545A/M', 25, 450, 450, 24.95, 18, 18, [222.5, -18.95, -222.5]],
  ['AHB4560A/M', 25, 600, 450, 24.95, 24, 18, [297.5, -18.95, -222.5]],
  ['AHB4560B/M', 25, 600, 450, 55, 24, 18, [297.5, -49, -222.5]],
  ['B1212F B1212T', 25.4, 304.8, 304.8, 60, 12, 12, [0, -30, 0]],
  ['B1218F B1218T', 25.4, 457.2, 304.8, 60, 18, 12, [228.6, -55, -152.4]],
  ['B1218FX', 25.4, 457.2, 304.8, 58, 18, 12, [0, -53, 0]],
  ['B1224F B1224T', 25.4, 609.6, 304.8, 60, 24, 12, [304.8, 0, -152.4]],
  ['B1224FE', 25.4, 609.6, 304.8, 58, 22, 10, [304.8, -53, -152.4]],
  ['B1224FX', 25.4, 609.6, 304.8, 58, 24, 12, [0, -53, 0]],
  ['B1236F B1236T', 25.4, 914.4, 304.8, 60, 36, 12, [457.2, 0, -152.4]],
  ['B1818F B1818T', 25.4, 457.2, 457.2, 60, 18, 18, [228.6, -55, -228.6]],
  ['B1824F B1824T', 25.4, 609.6, 457.2, 60, 24, 18, [304.8, 0, -228.6]],
  ['B1824FE', 25.4, 609.6, 457.2, 58, 22, 16, [304.8, -53, -228.6]],
  ['B1824FX', 25.4, 609.6, 457.2, 58, 24, 18, [0, -53, 0]],
  ['B3030A B3030L', 25, 300, 300, 60, 12, 12, [0, -30, 0]],
  ['B3045A B3045L', 25, 450, 300, 60, 18, 12, [225, -55, -150]],
  ['B3045AE', 25, 450, 300, 58, 16, 10, [225, -53, -150]],
  ['B3045AX', 25, 450, 300, 58, 18, 12, [0, -53, 0]],
  ['B3060A B3060L', 25, 600, 300, 60, 24, 12, [300, 0, -150]],
  ['B3060AE', 25, 600, 300, 58, 22, 10, [300, -53, -150]],
  ['B3060AX', 25, 600, 300, 57.8, 24, 12, [0, -52.8, 0]],
  ['B3090A B3090L', 25, 900, 300, 60, 36, 12, [450, 0, -150]],
  ['B4545A B4545L', 25, 450, 450, 60, 18, 18, [225, -55, -225]],
  ['B4560A B4560L', 25, 600, 450, 60, 24, 18, [300, 0, -225]],
  ['B4560AE', 25, 600, 450, 58, 22, 16, [300, -53, -225]],
  ['B4560AX', 25, 600, 450, 58, 24, 18, [0, -53, 0]],
  ['MB1445', 25.4, 1143, 355.6, 12.7, 45, 14, [0, 0, 0]],
  ['PBG11101', 25.4, 304.8, 304.8, 25, 11, 11, [0, -12.5, 0]],
  ['PBG11102', 25.4, 609.6, 304.8, 25, 23, 11, [0, -12.5, 0]],
  ['PBG11103', 25.4, 914.4, 304.8, 25, 35, 11, [0, -12.5, 0]],
  ['PBG11118', 25.4, 609.6, 457.2, 25, 23, 17, [0, -12.5, 0]],
  ['PBG11119', 25.4, 457.2, 304.8, 25, 17, 11, [0, -12.5, 0]],
  ['PBG11120', 25.4, 457.2, 457.2, 25, 17, 17, [0, -12.5, 0]],
  ['PBG3045A', 25, 450, 300, 25, 18, 12, [222.5, -19, -147.5]],
  ['PBG3060A', 25, 600, 300, 25, 24, 12, [297.5, -19, -147.5]],
  ['PBG3090A', 25, 900, 300, 25, 36, 12, [447.5, -19, -147.5]],
  ['PBG4545A', 25, 450, 450, 25, 18, 18, [222.5, -19, -222.5]],
  ['PBG4560A', 25, 600, 450, 25, 24, 18, [297.5, -19, -222.5]],
  ['PBG51501', 25, 300, 300, 25, 11, 11, [0, -12.5, 0]],
  ['PBG51502', 25, 600, 300, 25, 23, 11, [0, -12.5, 0]],
  ['PBG51503', 25, 900, 300, 25, 35, 11, [0, -12.5, 0]],
  ['PBG51522', 25, 600, 450, 25, 23, 17, [0, -12.5, 0]],
  ['PBG51523', 25, 450, 300, 25, 17, 11, [0, -12.5, 0]],
  ['PBG51524', 25, 450, 450, 25, 17, 17, [0, -12.5, 0]],
  ['PBG52502', 25, 600, 300, 55, 23, 11, [0, -42.5, 0]],
  ['PBG52503', 25, 900, 300, 55, 35, 11, [0, -42.5, 0]],
  ['PBG52522', 25, 600, 450, 55, 23, 17, [0, -42.5, 0]],
]) {
  const type = pitch === 25 ? 'M6' : '1/4-20';
  const sockets = [];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const x = (i - (cols - 1) / 2) * pitch;
      const z = (j - (rows - 1) / 2) * pitch;
      if (codes === 'CMMP1212V' && Math.max(Math.abs(x), Math.abs(z)) <= 25.4) continue;
      sockets.push({
        x,
        y: thickness,
        z,
        type,
        label: [+x.toFixed(2), +(-z).toFixed(2)].join(', ') + ' mm',
      });
    }
  for (const code of codes.split(' '))
    breadboards[code] = {
      kind: 'breadboard',
      name: width + ' × ' + length + ' mm breadboard',
      width,
      length,
      pitch,
      origin,
      rotationXYZ: yaw && [0, yaw, 0],
      sockets,
    };
}

function tap(x, y, z, type) {
  return { x, y, z, type, label: [+x.toFixed(3), +(-z).toFixed(3)].join(', ') + ' mm' };
}

function rectangle(x, z) {
  return [-x, x].flatMap((dx) => [
    [dx, -z],
    [dx, z],
  ]);
}

for (const [code, cols, rows, origin] of [
  ['M45B1015/M', 6, 4, [14.96251, 72.92381, 136.1116]],
  ['M45B1515/M', 6, 6, [52.03045, 62.42154, 123.68644]],
  ['M45B1530/M', 12, 6, [64.98749, 158.87844, 249.18236]],
  ['M45B4', 6, 4, [-12.07322, 94.20396, 139.0864]],
  ['M45B6', 6, 6, [15.03916, 76.31273, 136.9346]],
  ['M45B612', 12, 6, [190.40857, 111.83377, 221.29248]],
  ['MBY12', 12, 12],
  ['MBY1218', 12, 18],
  ['MBY1515/M', 6, 6],
  ['MBY3030/M', 12, 12],
  ['MBY3045/M', 18, 12],
  ['MBY6', 6, 6],
  ['MS12B', 12, 12, [1.26245, 5.40174, -7.57161]],
  ['MS12B/M', 12, 12, [-4.64033, 10.34181, -7.81301]],
]) {
  const metric = code.endsWith('/M');
  const p = metric ? 25 : 25.4;
  const diagonal = code.startsWith('M45');
  const mini = code.startsWith('MBY');
  const pitch = diagonal ? p / Math.SQRT2 : p / (mini ? 2.5 : 2);
  const y = mini || diagonal ? 12.7 : 9.525;
  const width = p * cols,
    length = p * rows;
  const holes = rectangle(width / 2 - p, length / 2 - p);
  if (mini && cols >= 12) holes.push([0, 0]);
  const nx = diagonal ? (rows === 4 ? 7 : cols === 6 ? 8 : 16) : Math.round(width / pitch) - 1;
  const nz = diagonal ? (rows === 4 ? 5 : 8) : Math.round(length / pitch) - 1;
  const type = diagonal ? (metric ? 'M6' : '1/4-20') : metric ? 'M3' : '4-40';
  const sockets = [];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x = (i - (nx - 1) / 2) * pitch;
      const z = (j - (nz - 1) / 2) * pitch;
      const a = Math.min(i, nx - 1 - i),
        b = Math.min(j, nz - 1 - j);
      if (diagonal) {
        if (rows === 4 ? a === 0 && b === 1 : a === b && (a === 0 || (cols === 6 && a === 1)))
          continue;
      } else if (holes.some(([u, v]) => Math.hypot(x - u, z - v) < (mini ? pitch * 1.15 : 1)))
        continue;
      sockets.push(tap(x, y, z, type));
    }
  breadboards[code] = {
    kind: 'breadboard',
    name: diagonal ? '45° breadboard' : 'Mini-Series breadboard',
    width,
    length,
    pitch,
    origin: origin ?? [0, 0, 0],
    rotateX: mini && code !== 'MBY3045/M' ? -90 : 0,
    sockets,
    deckHoles: metric ? holes : undefined,
  };
}

for (const [size, cols, rows, origin] of [
  ['6', 6, 6, [-76.2, -12.7, -76.2]],
  ['12', 12, 12, [20.01392, -10.07885, 33.12687]],
  ['1218', 18, 12, [-83.12949, 311.46055, 431.0417]],
  ['1824', 24, 18, [106.19037, 334.57784, 516.46505]],
  ['2412', 24, 12, [-297.04969, 0, -152.4]],
  ['1515/M', 6, 6, [-75, -12.7, -75]],
  ['3030/M', 12, 12, [-150, -12.7, -150]],
  ['3045/M', 12, 18, [-71.72952, 1.35629, 32.61516]],
  ['4560/M', 18, 24, [-97.51289, 7.32244, 42.16737]],
  ['6030/M', 24, 12, [-300, 0, -150]],
]) {
  const metric = size.endsWith('/M');
  const pitch = metric ? 25 : 25.4;
  const type = metric ? 'M6' : '1/4-20';
  const width = cols * pitch,
    length = rows * pitch;
  const holes = rectangle(width / 2 - 2 * pitch, length / 2 - 2 * pitch);
  if (Math.max(cols, rows) >= 18) holes.push([0, 0]);
  const plate = {
    kind: 'breadboard',
    name: 'Liquid-cooled baseplate',
    width,
    length,
    origin,
    pitch,
    deckHoles: metric ? holes : undefined,
    sockets: rectangle(width / 2 - pitch, length / 2 - pitch).map(([x, z]) =>
      tap(x, 12.7, z, type),
    ),
  };
  breadboards['WCB' + size] = plate;
  if (cols === 6) continue;
  const fitting = size === '3030/M' ? 0.51929 : size === '3045/M' ? 0.32972 : 0;
  const sockets = [];
  for (let i = 1 - cols; i < cols; i += 2)
    for (let j = 1 - rows; j < rows; j += 2)
      sockets.push(tap((i * pitch) / 2, 12.7 + fitting, (j * pitch) / 2, type));
  breadboards['MBC' + size] = {
    ...plate,
    name: 'Liquid-cooled breadboard',
    sockets,
    ...(fitting
      ? { origin: [origin[0], origin[1] - fitting, origin[2]], deckHoles: undefined }
      : {}),
  };
}

for (const [code, diameter, radius2, origin] of [
  ['RBB6A', 220, 5],
  ['RBB150A/M', 220, 5],
  ['RBB12A', 370, 29],
  ['RBB300A/M', 370, 32],
  ['RBB18A', 520, 74],
  ['RBB450A/M', 520, 74],
  ['RBB12', 370, 30.5, [-175, -25, -13]],
  ['RBB300/M', 370, 30.5, [-16.5, -13, 175]],
]) {
  const metric = code.endsWith('/M');
  const pitch = metric ? 25 : 25.4;
  const type = metric ? 'M6' : '1/4-20';
  const sockets = [];
  const height = origin ? 13 : 12.7;
  const start = origin ? 5.5 : Math.floor(Math.sqrt(radius2));
  for (let i = -start; i <= start; i++)
    for (let j = -start; j <= start; j++) {
      const r2 = i * i + j * j;
      if (r2 > radius2 || r2 === 73) continue;
      // The installed center inserts on these two exports use the other thread standard.
      if ((code === 'RBB450A/M' || code === 'RBB12A') && r2 <= 2) continue;
      if (
        code === 'RBB12A' &&
        ((r2 === 29 && (Math.abs(i) === 2 || i * j < 0)) || (i === 0 && Math.abs(j) === 2))
      )
        continue;
      sockets.push(tap(i * pitch, height, j * pitch, type));
    }
  if (origin) sockets.push(tap(0, height, 0, type));
  breadboards[code] = {
    kind: 'breadboard',
    name: 'Rotating breadboard',
    pitch,
    width: diameter,
    length: diameter,
    origin: origin ?? [0, 0, -height],
    rotateX: code === 'RBB300/M' ? 0 : -90,
    sockets,
  };
}

for (const suffix of ['', '/M']) {
  const p = suffix ? 25 : 25.4;
  const large = suffix ? 'M6' : '1/4-20';
  const small = suffix ? 'M4' : '8-32';
  for (const [code, width, length, height] of [
    ['PTC1', 101.6, 144.1, 62.5],
    ['WCP4X6', 101.6, 176.4, 22],
    ['WCP2X2', 50.8, 74.8, 22],
  ]) {
    const sockets = [];
    const cold = code !== 'PTC1';
    if (code === 'WCP2X2') {
      for (const [x, z] of rectangle(10, 10)) sockets.push(tap(x, height, z, small));
      for (const sign of [-1, 1]) {
        for (const r of suffix ? [p / 2, (3 * p) / 4] : [p / 2])
          sockets.push(tap(sign * r, height, 0, small), tap(0, height, sign * r, small));
      }
      for (const [x, z] of rectangle(p / 4, (3 * p) / 4))
        sockets.push(tap(x, height, z, large), tap(z, height, x, large));
    } else {
      for (let i = -3; i <= 3; i++)
        for (let j = cold ? -5 : -4; j <= (cold ? 5 : 4); j++) {
          if (cold && Math.abs(i) === 1 && Math.abs(j) === 1) continue;
          const big = i % 2 && (cold ? j % 2 : !(j % 2));
          sockets.push(tap((i * p) / 2, height, (j * p) / 2, big ? large : small));
        }
    }
    if (cold) {
      for (const r of code === 'WCP4X6' ? [15, 30] : [15])
        for (const [x, z] of rectangle(r, r)) sockets.push(tap(x, height, z, '4-40'));
      if (suffix && code === 'WCP4X6')
        for (const [x, z] of [...rectangle(30, 68), ...rectangle(43, 30)])
          sockets.push(tap(x, height, z, small));
    }
    breadboards[code + suffix] = {
      kind: 'breadboard',
      name: 'Temperature-controlled plate',
      width,
      length,
      pitch: p / 2,
      origin: [0, cold ? -8 : -54.5, 0],
      sockets,
    };
  }
}

for (const [codes, origin, y, dx, dz] of [
  ['PHYS24BB', [0, -24.892, 25], 24.892, 0, -12.2991],
  ['PHYS24BB/M', [-24.11435, -1.11803, -35.10793], 25, 0, 27.6],
  ['PHYS24/M', [142.63131, -538.94605, 1242.17155], 291.7, -64.827, 0],
  ['PHYS24M/M PHYS24ME/M', [-131.98874, -546.4179, 1537.24405], 291.7, -64.827, 0],
]) {
  const metric = codes.endsWith('/M');
  const pitch = metric ? 25 : 25.4;
  const assembled = !codes.startsWith('PHYS24BB');
  const sockets = [];
  for (let row = 0; row < 15; row++)
    for (let col = 0; col < 22; col++) {
      const edge = Math.min(col, 21 - col);
      if (row === 1 && edge === 1) continue;
      if (row < 5 && edge >= 7) continue;
      if (row >= 5 && row < 10 && edge >= 8) continue;
      if (row >= 11 && edge < [2, 2, 3, 4][row - 11]) continue;
      const across = (col - 10.5) * pitch,
        along = (row - 7) * pitch;
      sockets.push(
        tap(
          dx + (assembled ? -along : across),
          y,
          dz + (assembled ? across : along),
          metric ? 'M6' : '1/4-20',
        ),
      );
    }
  for (const code of codes.split(' '))
    breadboards[code] = {
      kind: 'breadboard',
      name: 'Physiology platform',
      origin,
      pitch,
      sockets,
      width: assembled ? (code === 'PHYS24/M' ? 667.6742 : 754.6373) : 600,
      length: assembled ? 600 : metric ? 530.2 : 450,
      deckHoles: assembled
        ? [...rectangle(275, 275), [0, 0]]
        : metric
          ? rectangle(237.5, 125)
          : undefined,
    };
}

for (const [code, origin, y, width, length, dx = 0, dz = 0] of [
  ['PMP-2XY', [-77.91896, 6.07102, -178.6182], 123.66, 675.056, 457.2],
  ['PMP-2XY/M', [-77.31896, 6.07102, -175.4182], 123.66, 668.656, 450],
  ['PMP1000', [-115.53732, -0.24053, -199.40459], 123.66, 759.1119, 457.2],
  ['PMP1000/M', [-85.95809, -184.58506, 71.93113], 107.15, 750.4508, 451.2836, 3.24926, -0.6418],
  ['PMP2XY', [193.72133, 231.11739, 376.93437], 116.675, 675.2592, 457.2],
  ['PMP2XY/M', [193.72133, 231.11179, 373.73437], 116.675, 668.8592, 451.2, 0, -0.6],
]) {
  const metric = code.endsWith('/M');
  const pitch = metric ? 25 : 25.4;
  const sockets = [];
  for (let i = -11.5; i < 12; i++)
    for (let j = -8.5; j < 9; j++) {
      if (Math.abs(i) < 4 && j > -1) continue;
      sockets.push(tap(dx + i * pitch, y, dz + j * pitch, metric ? 'M6' : '1/4-20'));
    }
  let deckHoles;
  if (code === 'PMP1000/M')
    deckHoles = [
      [0, 25],
      [-75, -25],
      [75, -25],
    ];
  if (code === 'PMP2XY/M')
    deckHoles = [-200, 200].flatMap((x) => [
      [x, -75],
      [x - 25, 75],
      [x + 25, 75],
    ]);
  breadboards[code] = {
    kind: 'breadboard',
    name: 'Translating XY platform',
    width,
    length,
    pitch,
    origin,
    rotationXYZ: [0, 90, 0],
    sockets,
    deckHoles,
  };
}
