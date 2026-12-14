import { axialParts, end } from './axialParts.js';

// Add lateral connections without losing a plate's post tap or the datum
// used by older assemblies. In this frame the cage axis is always +X.
export function cageProfiles(mounts) {
  const parts = { ...axialParts };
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
  // SP01 and SP02 have opposite M3 and 4-40 taps. Use M3 underneath.
  for (const [code, origin] of [
    ['SP01', [0, -12.4968, 3.175]],
    ['SP02', [-12.4968, 0, 3.175]],
  ])
    add(
      code,
      {
        kind: 'mount',
        name: '16 mm cage plate',
        origin,
        base: 'M3',
        rotationXYZ: code === 'SP02' ? [0, 90, 180] : undefined,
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
        initial: 0,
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
