import { axialParts, end } from './axialParts.js';
import { opticalPlatforms } from './postMounts.js';

// Add lateral connections without losing a plate's post tap or the datum
// used by older assemblies. In this frame the cage axis is always +X.
export function cageProfiles(mounts) {
  const parts = { ...axialParts, ...opticalPlatforms };
  const add = (code, overrides, sockets) => {
    const profile = parts[code] ?? mounts[code];
    parts[code] = { ...profile, ...overrides, sockets: [...(profile?.sockets ?? []), ...sockets] };
  };
  const clamp = (thread, y, width) => ({
    type: 'tubeClamp',
    thread,
    width,
    x: 0,
    y,
    z: 0,
    label: thread + ' slip fit',
  });
  for (const [code, part] of Object.entries(mounts)) {
    const size = /^LMR(05|1|1\.5|2|3|30)(?:\/M)?(?:-P5)?$/.exec(code)?.[1];
    // The rear retaining lip is smaller than the thread.
    if (size) add(code, {}, [end('SM' + size, part.depth / 2, part.center)]);
  }
  for (const suffix of ['', '/M']) {
    const base = suffix ? 'M4' : '8-32';
    for (const [thread, height, origin] of [
      ['SM05', 14.605, [0, -14.605, 5.08]],
      ['SM1', 22.098, [0, -22.098, 5.08]],
      ['SM1.5', 28.194, [-18.20358, -19.56021, 3.31227]],
      ['SM2', 36.83, [0, -36.83, 6.35]],
      ['SM30', 24.13, [0, -24.13, 0]],
      ['SM3', 50.8, [0, 6.35, -50.8]],
    ]) {
      const code = thread + 'RC' + suffix;
      const wide = thread === 'SM2' || thread === 'SM3';
      add(
        code,
        mounts[code]
          ? {}
          : {
              kind: 'mount',
              name: thread + ' slip ring',
              base,
              origin,
            },
        [clamp(thread, height, wide ? 12.7 : 10.16)],
      );
      // Turn the CAD +Z mounting axis up and the through bore along X.
      if (thread === 'SM3') parts[code].rotationXYZ = [-90, 0, -90];
    }
    for (const [code, height, origin] of [
      ['CP08', 20.32],
      ['CP11', 20.32],
      ['LCP01', 35.56],
      ['LCP01T', 35.56],
      ['LCP03', 35.56],
      ['LCP08', 35.56, suffix ? [-6.73599, -46.15945, 10.7556] : [-10.25031, -40.71802, 8.91323]],
    ]) {
      add(
        code + suffix,
        {
          kind: 'mount',
          name: (height === 20.32 ? '30' : '60') + ' mm cage plate',
          base,
          origin: origin ?? [0, -height, 0],
        },
        [],
      );
    }
  }
  for (const [code, origin] of [
    ['CP12', [0, -20.32, 0]],
    ['CP36', [0, -20.32, 0]],
    ['LCP09', [0, -35.56, 6.35]],
    ['LCP36', [-9.45921, -32.96567, 3.22895]],
  ])
    add(code, { kind: 'mount', name: 'Cage tube clamp', origin }, []);
  add('SMR2C', {}, [clamp('SM2', 36.83, 10.16)]);
  for (const [code, origin, rotationXYZ] of [
    ['SP01', [0, -12.4968, 3.175]],
    ['SP02', [-12.4968, 0, 3.175], [0, 90, 180]],
    ['SP03', [0, 12.4968, 0], [0, 90, 180]],
  ])
    add(
      code,
      {
        kind: 'mount',
        name: '16 mm cage plate',
        origin,
        base: 'M3',
        rotationXYZ,
      },
      [{ type: '4-40', x: 0, y: 24.9936, z: 0, label: 'Opposite tap' }],
    );
  for (const [i, depth] of [5.715, 6.35, 6.35, 7.62, 7.62, 7.62, 7.62, 7.62].entries()) {
    const code = 'SP' + String(i + 7).padStart(2, '0');
    add(code, { kind: 'mount', name: '16 mm cage plate', origin: [0, -12.4968, 0] }, []);
    plate(code, 16, 12.4968, depth);
  }

  add(
    'SP15',
    { kind: 'mount', name: 'Cage adapter plate', origin: [18.6995, 0.47045, 0.5355], base: '8-32' },
    [],
  );

  function plate(code, spacing, y, depth, thread, slip = false) {
    const rod = spacing === 16 ? 'SR' : 'ER';
    const holes = [];
    for (const dy of [-spacing / 2, spacing / 2])
      for (const z of [-spacing / 2, spacing / 2])
        holes.push({
          type: 'rod',
          rod,
          spacing,
          x: -depth / 2,
          y: y + dy,
          z,
          label:
            spacing + ' mm cage · ' + (dy > 0 ? 'upper' : 'lower') + (z > 0 ? ' right' : ' left'),
        });
    const sockets = [...holes];
    if (slip) sockets.push(clamp(thread, y, depth));
    else if (thread) for (const sign of [1, -1]) sockets.push(end(thread, (sign * depth) / 2, y));
    const key = parts[code]?.cage ? 'secondCage' : 'cage';
    add(code, { [key]: { spacing, rod, y, depth, holes } }, sockets);
  }
  plate('SP03', 16, 12.4968, 6.35);
  add('SP04/M', { kind: 'mount', name: 'Tall cage plate', origin: [0, 0, 3.175] }, []);
  plate('SP04/M', 16, 40.00373, 6.35, 'SM05');

  for (const [size, depth] of [
    ['05', 5.715],
    ['06', 6.35],
    ['08', 7.62],
    ['09', 7.62],
    ['15', 8.89],
    ['18', 10.16],
    ['20', 10.16],
  ]) {
    for (const code of ['CPM' + size, 'CPN' + size]) {
      add(code, { kind: 'mount', name: '30 mm cage plate', origin: [0, -20.32, 0] }, []);
      plate(code, 30, 20.32, depth);
    }
  }
  for (const [code, height, depth, centerZ, thread] of [
    ['CP4S', 20.32, 4, -2, 'SM1'],
    ['CP6S', 20.32, 6, -3, 'SM1'],
    ['CP6T', 20.32, 6, -3, 'SM1'],
    ['CP8S', 20.32, 8, -4, 'SM1'],
    ['CP8T', 20.32, 8, -4, 'SM1'],
    ['CP07', 25.4, 8.89, 4.445, 'SM1'],
    ['CP07T', 25.8445, 8.89, 4.445, 'SM1'],
    ['CP38', 25.4, 8.89, 4.445, 'SM1'],
    ['CP38T', 25.8445, 8.89, 4.445, 'SM1'],
    ['CP1XY', 20.32, 8.89, 4.445, 'SM05'],
    ['CP44F-B', 20.32, 6.35, 3.175, 'SM1'],
    ['CP90F-B', 20.32, 6.35, 3.175, 'SM1'],
  ]) {
    add(code, { kind: 'mount', name: '30 mm cage plate', origin: [0, -height, centerZ] }, []);
    plate(code, 30, height, depth, thread);
  }
  // The CP16 universal post tap accepts 8-32 or M4. Profiles have a single base.
  add(
    'CP16',
    {
      kind: 'mount',
      name: 'RMS cage plate',
      origin: [18.10655, -22.50581, -8.0696],
      base: '8-32',
    },
    [],
  );
  plate('CP16', 30, 20.32, 8.89);

  // Rods pass through the back plate. The removable front carries the other thread.
  for (const [code, spacing, height, depth, centerZ, front, thread] of [
    ['CP44F', 30, 20.32, 6.35, 3.175, 15.853, 'SM1'],
    ['CP90F', 30, 20.32, 6.35, 3.175, 15.85741, 'SM1'],
    ['LCP44F', 60, 35.56, 7.112, 0, 17.76476, 'SM2'],
    ['LCP90F', 60, 35.56, 7.112, 0, 17.76426, 'SM2'],
  ]) {
    add(code, { kind: 'mount', name: 'Removable cage plate', origin: [0, -height, centerZ] }, [
      end(thread, front - centerZ, height),
      end(thread, -depth / 2, height),
    ]);
    plate(code, spacing, height, depth);
  }

  // LCP4S takes cap screws on the inner square. Only LCP6X has eight through bores.
  for (const [code, height, depth, thread, origin] of [
    ['LCP4S', 35.306, 4.064, 'SM1', [0, -35.306, 2.032]],
    ['LCP6X', 35.306, 6, 'SM1', [0, -35.306, 3]],
    ['LCP6S', 35.56, 6, null, [0, -35.56, 0]],
    ['LCP8S', 35.56, 8, 'SM2', [0, -35.56, 0]],
    ['LCP44F-B', 35.56, 7.112, 'SM2', [25.41895, 6.41131, 51.88627]],
    ['LCP90F-B', 35.56, 7.112, 'SM2', [0, -35.56, 0]],
  ]) {
    add(code, { kind: 'mount', name: '60 mm cage plate', origin }, []);
    plate(code, 60, height, depth, thread);
  }
  plate('LCP6X', 30, 35.306, 6);
  add('LCP6S', {}, [end('SM2', 3, 35.56)]);
  add(
    'LCP04',
    {
      kind: 'mount',
      name: 'Nikon F cage adapter',
      base: 'M4',
      origin: [-35.56, 0, -3.302],
      rotationXYZ: [0, 90, 90],
    },
    [{ type: '8-32', x: 0, y: 71.12, z: 0, label: 'Opposite tap' }, end('SM2', -6.35, 35.56)],
  );
  plate('LCP04', 60, 35.56, 12.7);
  add(
    'LCP11',
    {
      kind: 'mount',
      name: 'SM2 cage plate',
      base: '8-32',
      origin: [39.75968, 82.74788, 39.70646],
      rotationXYZ: [0, 90, 180],
    },
    [end('SM2', -11.43, 36.195), end('SM2', 11.43, 36.195, true)],
  );
  plate('LCP11', 60, 36.195, 22.86);

  // Through-rod assemblies. Reserve the carriage and release plate as well
  // as the fixed plate. A moving lens cell is not a second fixed tube seat.
  const fromZ = [0, -90, 0];
  const fromY = [0, 0, 90];
  for (const [code, spacing, y, depth, origin, thread, rotationXYZ] of [
    ['ARV1', 30, 22.493, 19.05, [0.0013, -11.303, 0]],
    ['ARV1F', 30, 23.509, 19.05, [0.0013, -6.1595, 0]],
    ['CBR1', 30, 30.24, 19.05, [7.80356, 35.98271, -37.66667], null, [0, 0, 0]],
    ['C6W', 30, 19.812, 50.8, [25.4, -19.812, -25.4], 'SM1'],
    ['C6WR', 30, 19.812, 50.8, [25.4, -19.812, -25.4], 'SM1'],
    ['LC6W', 60, 38.1, 76.2, [0, -38.1, 0], 'SM2'],
    ['LC6WR', 60, 38.1, 76.2, [0, -38.1, 0], 'SM2'],
    ['CPVM', 30, 45.73854, 11.43, [0, -45.73854, -5.715], 'SM1'],
    ['CPVMP', 30, 45.72, 11.43, [-35.46612, -2.60212, -3.643], 'SM1', fromY],
    ['CPVMP2', 16, 33.401, 11.43, [-33.401, 5.715, 0], 'SM05', fromY],
    ['CXY1', 30, 24.765, 18.542, [0, -24.765, 2.921]],
    ['CXY1A', 30, 27.305, 18.542, [0, -27.305, 2.921]],
    ['CXY1Q', 30, 24.765, 28.0704, [0, -24.765, 7.6852]],
    ['CXY1QA', 30, 27.305, 28.045, [0, -27.305, 7.6725]],
    ['CXY2', 60, 46.99, 24.13, [8.636, -46.99, -8.763]],
    ['CXY2A', 60, 46.99, 24.13, [8.636, -46.99, -8.763]],
    ['HCA3-CP', 16, 26.68271, 15.24, [48.43425, -53.34371, -4.92506]],
    ['LCP30', 30, 36.83, 12.7, [0, -36.83, 0], 'SM1'],
    ['SCP05', 16, 13.97, 13.2334, [-0.17282, -13.35371, -3.04545]],
    ['SCP05T', 16, 13.97, 12.7, [0, -13.97, -6.35]],
    ['SM1Z', 30, 42.7736, 48.508, [0, -42.7736, 24.254]],
    ['SM1ZA', 30, 42.7736, 48.508, [0, -42.7736, 24.254]],
    ['SP30', 16, 21.3995, 11.303, [3.70158, -18.17288, -4.14539], null, fromZ],
    ['SRM05', 16, 12.4968, 11.0236, [0, -12.4968, -2.3368], null, fromZ],
    ['SSP05', 16, 15.875, 11.43, [0, -15.875, 5.715]],
  ]) {
    add(code, { kind: 'mount', name: spacing + ' mm cage assembly', origin, rotationXYZ }, []);
    plate(code, spacing, y, depth, thread);
  }
  plate('CPVM', 60, 45.73854, 11.43);
  plate('CPVMP', 60, 45.72, 11.43);
  plate('CPVMP2', 30, 33.401, 11.43);
  plate('VA100C/M', 30, 20.32, 9.652, 'SM05');

  // The post clamp and thumbscrew extend behind the SM1-threaded plate.
  for (const [code, depth, origin] of [
    ['CPTR10', 41.46612, [0, -41.529, -20.73306]],
    ['CPTR10/M', 41.46612, [0, -41.529, -20.73306]],
    ['CPTR20', 51.46612, [0, -41.529, -25.73306]],
    ['CPTR20/M', 51.46612, [0, -41.529, -25.73306]],
    ['CPTS10/M', 41.46611, [-6.7817, 26.35047, -41.331795]],
    ['CPTS20/M', 51.46611, [-6.7817, 26.35047, -46.331795]],
  ]) {
    add(code, { kind: 'mount', name: 'Offset cage plate', origin, rotationXYZ: fromZ }, [
      end('SM1', -depth / 2, 41.529),
    ]);
    plate(code, 30, 41.529, depth);
  }

  for (const code of Object.keys({ ...mounts, ...parts })) {
    const sku = code.replace('/M', '');
    if (/^LCP(02|33)$/.test(sku)) {
      plate(code, 30, 20.32, 12.7, 'SM1');
      plate(code, 60, 20.32, 12.7);
    } else if (/^SP(05|15)$/.test(sku)) {
      if (!mounts[code]?.rotationXYZ)
        add(code, { rotationXYZ: [0, 90, sku === 'SP05' ? 90 : -90] }, []);
      plate(code, 16, 20.32, 8.89, 'SM05');
      plate(code, 30, 20.32, 8.89);
    } else if (/^RCA(5|7|9|11)$/.test(sku)) {
      const spacing = sku === 'RCA5' ? 16 : sku === 'RCA11' ? 60 : 30;
      plate(
        code,
        spacing,
        ['RCA5', 'RCA7'].includes(sku) ? 30 : 50,
        8.89,
        spacing === 16 ? 'SM05' : spacing === 30 ? 'SM1' : 'SM2',
      );
    } else if (
      /^CP(01|02T?|02F|02FP|03|06F?|08|08FP|09T?|11|12|13|14|31|32|33T?|35|36|37|42|45T?|1T?M\d+)$/.test(
        sku,
      )
    ) {
      const slip = ['CP12', 'CP36'].includes(sku);
      const thread = /^(CP11|CP32)$/.test(sku)
        ? 'SM05'
        : slip || /^CP(02T?|02FP?|08FP|08|09T?|33T?|45T?)$/.test(sku)
          ? 'SM1'
          : null;
      plate(code, 30, 20.32, sku.endsWith('T') ? 12.7 : 8.89, thread, slip);
    } else if (/^LCP(01T?|03|06|07T?|08|09|10|31|34T?|35|36|45T?)$/.test(sku)) {
      const slip = ['LCP09', 'LCP36'].includes(sku);
      const thread =
        sku === 'LCP10' ? 'SM1.5' : slip || /^LCP(01|07|08|34|45)T?$/.test(sku) ? 'SM2' : null;
      plate(code, 60, 35.56, sku.endsWith('T') ? 22.86 : 12.7, thread, slip);
    } else if (/^SP(01|02|06T?)$/.test(sku)) {
      plate(code, 16, 12.4968, sku.endsWith('T') ? 10.16 : 6.35, sku === 'SP01' ? null : 'SM05');
    }
  }
  return parts;
}

function cageFor(part, spacing) {
  return part.cage?.spacing === spacing
    ? part.cage
    : part.secondCage?.spacing === spacing
      ? part.secondCage
      : undefined;
}

// A packed set (or four matching individual rods) supports another plate.
// The shaft starts flush at the rear of the first plate. The second plate
// must fit entirely between the first plate and the far end of the rods.
export function rodAssembly(parent, part, pair, items) {
  const cage = cageFor(parent.part, pair.seat.spacing);
  const set =
    part.pack ||
    cage.holes.every((s) => {
      const other = items[parent.used.get(s)];
      return s === pair.target || other?.part.length === part.length;
    });
  if (!set) return part;
  const y = cage.y - pair.seat.y,
    z = -pair.seat.z;
  const sockets = [{ type: 'cage', x: part.length, y, z, label: cage.spacing + ' mm cage end' }];
  return { ...part, sockets, cage };
}

const locked = (screw, seat, extra) => ({ locked: true, depth: 0, screw, seat, ...extra });

export function axialJoint(parent, socket, part, taken, inletIndex = null) {
  if (socket.type === 'thread') {
    if (parent.kind !== 'tube' && part.kind !== 'tube') return null;
    if (part.projection && !(parent.clearDepth >= part.projection)) return null;
    if (parent.projection && !(part.clearDepth >= parent.projection)) return null;
    const fitsInlet = (s) =>
      s?.type === 'thread' &&
      !taken?.has(s) &&
      s.male !== socket.male &&
      s.thread === socket.thread;
    const defaultInlet = part.sockets?.find(
      (s) => s.type === 'thread' && s.male !== socket.male && s.thread === socket.thread,
    );
    const inlet =
      inletIndex != null ? part.sockets?.[inletIndex] : part.sockets?.find(fitsInlet);
    if (!fitsInlet(inlet)) return null;
    const sign = socket.x * inlet.x > 0 ? -1 : 1;
    return locked(
      socket.thread + ' thread',
      { x: socket.x - sign * inlet.x, y: socket.y - inlet.y, z: 0 },
      {
        angle: sign < 0 ? 180 : 0,
        inlets: [inlet],
        inlet: inlet === defaultInlet ? null : part.sockets.indexOf(inlet),
        target: socket,
      },
    );
  }
  if (socket.type === 'tubeClamp') {
    if (part.kind !== 'tube' || part.thread !== socket.thread || part.sleeved) return null;
    const travel = (part.length - socket.width) / 2;
    if (travel < 0) return null;
    return locked(socket.label, socket, {
      slide: {
        axis: 'x',
        minimum: -travel,
        maximum: travel,
        // A source starts with its output face flush with the front of the clamp.
        initial: part.head ? -travel : 0,
        label: 'Tube offset (mm)',
      },
    });
  }
  if (socket.type === 'rod') {
    if (
      part.kind !== 'rod' ||
      part.rod !== socket.rod ||
      part.length < cageFor(parent, socket.spacing).depth
    )
      return null;
    const { holes, y } = cageFor(parent, socket.spacing);
    if (part.pack && socket !== holes[0]) return null;
    const seat = part.pack ? { ...socket, y, z: 0 } : socket;
    return locked(
      socket.rod + ' rod clamp',
      seat,
      part.pack ? { holes, claims: holes } : { target: socket },
    );
  }
  if (socket.type === 'cage') {
    const cage = cageFor(part, parent.cage.spacing);
    if (!cage || part.kind === 'rod' || part.kind === 'carrier') return null;
    const minimum = parent.cage.depth + cage.depth / 2;
    const maximum = parent.length - cage.depth / 2;
    if (maximum < minimum) return null;
    return locked(
      socket.label,
      { x: 0, y: socket.y - cage.y, z: socket.z },
      {
        inlets: cage.holes,
        claims: [],
        span: cage.depth,
        target: socket,
        slide: { axis: 'x', minimum, maximum, initial: maximum, label: 'Plate center (mm)' },
      },
    );
  }
}
