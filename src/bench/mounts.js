import { parts, joint, threads } from '../mechanics/joints.js';
import { mountingFrame } from '../mechanics/cad.js';
import { stages, boltOffsets, boltPattern } from './stages.js';
import { postHolders } from './postHolders.js';
import { posts } from './posts.js';
import { postMounts } from './postMounts.js';
import { mirrorMounts } from './mirrorMounts.js';

export const deckBounds = { x: 600, y: 300, center: 12.5 };
export const deckCode = 'B60120L';
export const pitch = 25;
// The two central rows and columns straddle the center of the Nexus board.
export const deckOrigin = [587.5, 60, -287.5];
export const faces = ['−Y', '+Y', '−X', '+X', '−Z', '+Z'];
export const inserts = [
  'laser',
  'detector',
  'lens',
  'mirror',
  'phase',
  'polarizer',
  'quarter',
  'half',
  'splitter',
  'pbs',
  'iris',
  'stop',
];

const openings = {
  'LMR05/M': 11.049,
  'LMR18/M': 15.748,
  'LMR1/M': 22.9108,
  LMR1: 22.9108,
  'LMR1.5/M': 34.925,
  'LMR2/M': 48.26,
  'CP33/M': 22.9108,
  KM100: 23.876,
  'KM100-E02': 23.876,
  KS1: 23.876,
};

export const mounts = Object.assign(Object.create(null), parts, stages, {
  KM100: {
    kind: 'mount',
    name: 'Kinematic mirror mount',
    center: 25.4,
    faceOffset: 15.9893,
    diameter: 50.8,
    sockets: [],
    clearance: true,
    origin: [-25.31557, 13.46785, -1.08884],
    rotationXYZ: [0, 0, 90],
  },
  'KM100-E02': {
    kind: 'mount',
    name: 'Visible mirror and mount',
    center: 25.4,
    faceOffset: 14.4963,
    diameter: 50.8,
    sockets: [],
    clearance: true,
    origin: [5.57099, -9.0665, -14.7193],
  },
  KS1: {
    kind: 'mount',
    name: 'Precision mirror mount',
    center: 25.146,
    faceOffset: 17.25834,
    diameter: 50.8,
    sockets: [],
    clearance: true,
    origin: [9.92362, 3.76269, 41.79473],
    rotationXYZ: [0, -90, 0],
  },
  'CP33/M': {
    kind: 'mount',
    name: '30 mm cage plate',
    base: 'M4',
    center: 20.32,
    diameter: 40.64,
    sockets: [],
  },
});

Object.assign(mounts, posts, postHolders, postMounts, mirrorMounts);

// Both series use the same mounting face and optical axis.
for (const [size, aperture, diameter, center, depth, clear] of [
  ['5', 5, 12.3351, 12.7, 5.715, 3.81],
  ['6', 6, 12.3351, 12.7, 6.35, 4.826],
  ['7', 7, 12.3351, 12.7, 6.35, 5.842],
  ['8', 8, 12.55646, 13.97, 6.35, 6.858],
  ['9', 9, 12.55646, 13.97, 6.35, 7.874],
  ['10', 10, 13.71998, 13.97, 6.35, 8.763],
  ['15', 15, 20.32, 17.78, 10.16, 12.7],
  ['20', 20, 25.4, 20.828, 10.16, 17.272],
  ['30', 30, 35.56, 25.4, 10.16, 27.94],
  ['40', 40, 53.34, 33.02, 12.7, 37.452],
  ['45', 45, 53.34, 33.02, 12.7, 42.418],
  ['75', 75, 83.312, 50.8, 12.7, 71.374],
  ['3', 76.2, 83.312, 50.8, 12.7, 71.374],
  ['100', 100, 118.11, 76.2, 19.05, 96.393],
  ['4', 101.6, 118.11, 76.2, 19.05, 96.774],
]) {
  const code = 'LMR' + size + '/M';
  mounts[code] = {
    ...parts['LMR1/M'],
    name: 'Ø' + aperture + ' mm lens mount',
    aperture,
    diameter,
    center,
    depth,
  };
  openings[code] = clear;
}
for (const code of Object.keys(openings)) {
  if (!code.endsWith('/M')) continue;
  const imperial = code.slice(0, -2);
  mounts[imperial] = { ...mounts[code], base: '8-32' };
  openings[imperial] = openings[code];
}

for (const inches of [1, 1.5, 2, 3, 4, 6]) {
  const length = inches * 25.4;
  for (const metric of [true, false]) {
    mounts['PH' + inches + (metric ? '/M' : '')] = {
      ...parts.PH2,
      base: metric ? 'M6' : '1/4-20',
      length,
      name: inches + '″ post holder',
      depth: +(length - (metric ? 6 : 6.9)).toFixed(1),
      sockets: [{ ...parts.PH2.sockets[0], y: length }],
    };
  }
}
mounts['PH150/M'] = {
  ...parts['PH100/M'],
  name: '150 mm post holder',
  length: 150,
  depth: 143.1,
  sockets: [{ ...parts.PH2.sockets[0], y: 150 }],
};

// One slot over a table tap. The center counterbore takes a screw from underneath.
for (const code of ['BA1/M', 'BA1L/M']) {
  mounts[code] = {
    kind: 'base',
    name: 'Slotted mounting base',
    origin: [-25, code === 'BA1/M' ? -5 : 0, 0],
    sockets: [{ x: 25, y: 10, z: 0, type: 'M6', label: 'Center' }],
  };
}
for (const length of [40, 200, 250, 300]) {
  mounts['TR' + length + '/M'] = {
    ...parts['TR30/M'],
    name: length + ' mm post',
    length,
    sockets: [{ ...parts['TR30/M'].sockets[0], y: length }],
  };
}
for (const inches of [0.75, 1, 1.5, 3, 4, 6, 8, 10, 12]) {
  const length = inches * 25.4;
  mounts['TR' + (inches === 0.75 ? '075' : inches)] = {
    ...parts.TR2,
    name: inches + '″ post',
    length,
    sockets: [{ ...parts.TR2.sockets[0], y: length }],
  };
}
for (const metric of [true, false]) {
  const base = metric ? 'M6' : '1/4-20';
  const lengths = metric
    ? [12.5, 19, 25, 38, 50, 75, 100, 150, 300]
    : [0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 12];
  for (const n of lengths) {
    const length = metric ? n : n * 25.4;
    const code = metric ? Math.floor(n) + '/M' : String(n).replace(/^0\./, '0');
    mounts['RS' + code] = {
      kind: 'riser',
      shaft: 'RS',
      name: +length.toFixed(2) + ' mm pillar post',
      base,
      length,
      sockets: [{ x: 0, y: length, z: 0, type: base, label: 'Center' }],
    };
    if (length < 200) {
      const thread = metric ? 'M4' : '8-32';
      const sku = metric ? Math.floor(n) + 'P4/M' : code + 'P8';
      mounts['RS' + sku] = {
        ...mounts['RS' + code],
        base: thread,
        sockets: [{ x: 0, y: length, z: 0, type: thread, label: 'Center' }],
      };
    }
  }
}

// Family variants whose mechanical interfaces match the standard part.
// A -P5 download contains one copy of the part.
for (const series of ['', '/M']) {
  const metric = !!series;
  const sizes = metric ? [20, 30, 40, 50, 75, 100, 150] : ['075', 1, 1.5, 2, 3, 4, 6];
  for (const n of sizes) {
    const code = 'TR' + n + series;
    mounts[code + '-P5'] = mounts[code];
    mounts['TRA' + n + series] = mounts[code];
    if (metric ? n <= 75 : ![4, 6].includes(n)) mounts['TR' + n + 'V' + series] = mounts[code];
    if ((metric ? [50, 75] : [2, 3]).includes(n)) mounts['TR' + n + 'E' + series] = mounts[code];
  }
  for (const n of metric ? [20, 30, 40, 50, 75, 100] : [1, 1.5, 2, 3, 4, 6]) {
    const code = 'PH' + n + series;
    if (metric || n !== 6) mounts[code + '-P5'] = mounts[code];
    if (!metric) mounts[code + '-ST'] = mounts[code];
    if (n < (metric ? 100 : 4))
      mounts['PH' + n + 'V' + series] = {
        ...mounts[code],
        depth: +(mounts[code].length - 6.1).toFixed(1),
      };
  }
  for (const n of ['05', '1', '2']) {
    const code = 'LMR' + n + series;
    mounts[code + '-P5'] = mounts[code];
    openings[code + '-P5'] = openings[code];
  }
}
// This short vacuum post is drawn with the setscrew pointing down.
mounts['TR20V/M'] = { ...mounts['TR20/M'], origin: [0, 0, 0], rotateX: 180 };

export function kit(code) {
  return {
    codes: [
      code === 'LMR2/M' ? 'PH30/M' : 'PH40/M',
      mounts[code]?.base === '8-32' ? 'TR2' : 'TR30/M',
      code,
    ],
  };
}

// Clock the loose mount once. This is a starting adjustment, not a vendor tolerance.
export function looseMount(cad) {
  if (!Object.hasOwn(openings, cad.codes.at(-1))) return cad;
  const yaw = ((Math.random() < 0.5 ? -1 : 1) * (5 + Math.floor(Math.random() * 26))) / 10;
  return { ...cad, yaw };
}

export function connection(parent, code, tap, port = 0) {
  const part = tap ? { base: tap.type } : mounts[code];
  const socket = parent?.sockets[port];
  if (!part || !socket || parent.kind === 'board') return null;
  if (part.pattern) return boltPattern(parent, socket, part.pattern);
  if (socket.type === 'rsClamp') {
    if (part.shaft !== 'RS') return null;
    const depth = Math.min(parent.depth, part.length - 3);
    return depth >= socket.minimum ? { depth, screw: 'Flexure clamp' } : null;
  }
  if (part.slot)
    return ['M6', '1/4-20'].includes(socket.type)
      ? { depth: 0, screw: socket.type + ' cap screw through slot' }
      : null;
  if (part.clearance) {
    if (part.postOnly && parent.kind !== 'post') return null;
    if (socket.type === 'stud' && ['M4', '8-32'].includes(socket.thread))
      return { depth: 0, screw: 'Cap screw in place of stud' };
    return ['M4', '8-32'].includes(socket.type)
      ? { depth: 0, screw: socket.type + ' cap screw' }
      : null;
  }
  return joint(parent, socket, part);
}

// Older layouts only recorded a terminal tap. New ones keep the measured
// mounting frame with each part so a saved stack works before reconnecting CAD.
export function tapAt(cad, index) {
  return cad.taps?.[index] ?? (index === cad.codes.length - 1 ? cad.tap : undefined);
}

// Only a freestanding cube with the factory pair may be turned over.
// A custom choice of bottom face, or an occupied upper tap, fixes its orientation.
function reversed(cad) {
  const tap = tapAt(cad, 0);
  if (cad.codes.length !== 1 || !tap?.reversible || !tap.exit) return;
  const { exit, reversible, ...bottom } = tap;
  return { ...cad, taps: [{ ...exit, reversible, exit: bottom }] };
}

export function forBoard(cad) {
  return tapAt(cad, 0)?.exit?.type === 'M6' ? (reversed(cad) ?? cad) : cad;
}

function definition(cad, index) {
  if (cad.face !== undefined) return;
  const tap = tapAt(cad, index);
  if (tap?.point) return mountingFrame(tap, tap.exit);
  return tap ? undefined : mounts[cad.codes[index]];
}

export function boardPattern(cad) {
  if (cad.face !== undefined || tapAt(cad, 0)) return;
  const pattern = mounts[cad.codes[0]]?.pattern;
  return pattern && boltOffsets(pattern, 'M6');
}

// Project a socket through any rotations below it, in local Y-up coordinates.
export function seatPosition(parent, socket) {
  const a = (parent.angle * Math.PI) / 180;
  return {
    x: parent.x + socket.x * Math.cos(a) + socket.z * Math.sin(a),
    y: parent.y + socket.y,
    z: parent.z + socket.z * Math.cos(a) - socket.x * Math.sin(a),
  };
}

export function stack(cad) {
  let parent;
  // The small rotation platform straddles four neighboring taps. Its anchor
  // is the first hole, while the platform and all its sockets use the center.
  const offset = boardPattern(cad)?.[0][0] === -pitch / 2 ? pitch / 2 : 0;
  let y = 0,
    x = offset,
    z = offset,
    angle = 0,
    maxDepth = 0;
  const items = cad.codes.map((code, index) => {
    const part = definition(cad, index);
    let insertion;
    if (index) {
      const port = cad.ports?.[index - 1] ?? 0;
      const pair = connection(parent.part, code, tapAt(cad, index), port);
      if (!pair) throw Error('Incompatible mounting points.');
      const socket = parent.part.sockets[port];
      ({ x, y, z } = seatPosition(parent, socket));
      angle += cad.turns?.[index - 1] ?? 0;
      const saved = cad.depths?.[index - 1];
      if (pair.depth) {
        const minimum = socket.minimum ?? 10;
        const depth = saved ?? (maxDepth ? undefined : cad.depth) ?? pair.depth;
        maxDepth = pair.depth;
        if (!Number.isFinite(depth) || depth < minimum || depth > maxDepth)
          throw Error('Check insertion depth.');
        insertion = { minimum, maximum: maxDepth, depth };
        y -= depth;
      } else if (saved != null) throw Error('No post clamp at this joint.');
    }
    parent = { code, part, x, y, z, angle, insertion };
    return parent;
  });
  const top = items.at(-1);
  const opening = top.part && Object.hasOwn(openings, top.code) ? openings[top.code] : undefined;
  const center = opening ? y + top.part.center : null;
  return { items, top, center, opening, maxDepth };
}

function validPoint(tap) {
  return (
    tap &&
    (tap.index === undefined || (Number.isSafeInteger(tap.index) && tap.index >= 0)) &&
    Object.hasOwn(threads, tap.type) &&
    [-1, 1].includes(tap.side) &&
    [0, 1, 2].includes(tap.axis) &&
    Array.isArray(tap.point) &&
    tap.point.length === 3 &&
    tap.point.every((n) => Number.isFinite(n) && Math.abs(n) < 100000)
  );
}

export function validMount(p) {
  const cad = p.cad;
  if (!cad) return p.type !== 'hardware';
  if (
    !Array.isArray(cad.codes) ||
    !cad.codes.length ||
    cad.codes.length > 12 ||
    !cad.codes.every((c) => typeof c === 'string' && c.length && c.length <= 120)
  )
    return false;
  if (
    cad.depths !== undefined &&
    (cad.depth !== undefined ||
      !Array.isArray(cad.depths) ||
      cad.depths.length !== cad.codes.length - 1)
  )
    return false;
  if (
    cad.ports !== undefined &&
    (!Array.isArray(cad.ports) ||
      cad.ports.length !== cad.codes.length - 1 ||
      !cad.ports.every((v) => Number.isInteger(v) && v >= 0))
  )
    return false;
  if (
    cad.face !== undefined &&
    (!faces[cad.face] || !Number.isInteger(cad.face) || cad.codes.length !== 1)
  )
    return false;
  if (
    cad.turns !== undefined &&
    (!Array.isArray(cad.turns) ||
      cad.turns.length !== cad.codes.length - 1 ||
      !cad.turns.every(
        (turn, i) =>
          Number.isFinite(turn) &&
          Math.abs(turn) <= 180 &&
          (!mounts[cad.codes[i + 1]]?.pattern || turn % 90 === 0),
      ))
  )
    return false;
  if (cad.taps !== undefined) {
    if (
      cad.face !== undefined ||
      cad.tap ||
      !Array.isArray(cad.taps) ||
      cad.taps.length !== cad.codes.length ||
      !cad.taps.every(
        (tap, i) =>
          tap === null ||
          (canUseSavedTap(cad.codes[i]) && validPoint(tap) && (!tap.exit || validPoint(tap.exit))),
      )
    )
      return false;
  }
  if (cad.tap) {
    const { index, type, side } = cad.tap;
    if (
      cad.tap.point ||
      !canUseSavedTap(cad.codes.at(-1)) ||
      !Number.isInteger(index) ||
      index < 0 ||
      !['M4', '8-32', 'M6', '1/4-20', 'M3', '4-40'].includes(type) ||
      ![-1, 1].includes(side) ||
      cad.face !== undefined
    )
      return false;
  }
  try {
    const { top, opening, maxDepth } = stack(cad);
    if (cad.depth !== undefined && !maxDepth) return false;
    if (cad.yaw !== undefined && (!opening || !Number.isFinite(cad.yaw) || Math.abs(cad.yaw) > 180))
      return false;
    if (p.type === 'hardware') return true;
    return (
      cad.codes.length > 1 &&
      !!opening &&
      inserts.includes(p.type) &&
      (!top.part.clearance || p.type === 'mirror')
    );
  } catch {
    return false;
  }
}

// Previously unprofiled parts may already be in saved assemblies with
// drawing-confirmed custom faces. Preserve those exact joints on reload.
function canUseSavedTap(code) {
  return (
    !mounts[code] ||
    [mirrorMounts, postHolders, posts, postMounts].some((parts) => Object.hasOwn(parts, code))
  );
}

export function attach(base, child, port) {
  const a = base.cad;
  let b = child.cad;
  if (!a || !b || base.type !== 'hardware' || a.tap || b.face !== undefined) return null;
  const parent = definition(a, a.codes.length - 1);
  if (!parent) return null;
  const other = reversed(b);
  const matches = (cad, i) => connection(parent, cad.codes[0], tapAt(cad, 0), i);
  if (port === undefined)
    port = parent.sockets.findIndex((_, i) => matches(b, i) || (other && matches(other, i)));
  if (!matches(b, port)) {
    if (!other || !matches(other, port)) return null;
    b = other;
  }
  const codes = [...a.codes, ...b.codes];
  const ports = (c) => c.ports ?? Array(c.codes.length - 1).fill(0);
  const cad = { ...a, ...b, codes, ports: [...ports(a), port, ...ports(b)] };
  if (!cad.ports.some(Boolean)) delete cad.ports;
  const turns = (c) => c.turns ?? Array(c.codes.length - 1).fill(0);
  const isMount = Object.hasOwn(openings, b.codes[0]);
  const turn = isMount ? 0 : child.angle;
  if (a.turns || b.turns || turn) cad.turns = [...turns(a), turn, ...turns(b)];
  if (a.depths || b.depths || b.depth !== undefined) {
    const depths = (c) =>
      c.depths ??
      stack(c)
        .items.slice(1)
        .map((item) => item.insertion?.depth ?? null);
    cad.depths = [...depths(a), null, ...depths(b)];
    delete cad.depth;
  }
  if (a.taps || b.taps) {
    const taps = (c) => c.taps ?? Array(c.codes.length).fill(null);
    cad.taps = [...taps(a), ...taps(b)];
  }
  if (isMount && (child.angle || b.yaw !== undefined)) {
    const relative = child.angle + (b.yaw ?? 0) - base.angle - stack(a).top.angle;
    cad.yaw = Number(((((relative % 360) + 540) % 360) - 180).toFixed(6));
  }
  const next = { ...child, id: base.id, x: base.x, y: base.y, angle: base.angle, cad };
  return validMount(next) ? next : null;
}

export function detachTop(cad) {
  const next = { codes: cad.codes.slice(0, -1) };
  if (cad.taps?.slice(0, -1).some(Boolean)) next.taps = cad.taps.slice(0, -1);
  for (const key of ['ports', 'turns', 'depths']) {
    const values = cad[key]?.slice(0, -1);
    if (values?.some(Boolean)) next[key] = values;
  }
  if (cad.depth !== undefined && stack(next).maxDepth) next.depth = cad.depth;
  return next;
}

export function onBoard(cad) {
  if (cad.face !== undefined) return false;
  const tap = tapAt(cad, 0);
  if (tap) return tap.type === 'M6';
  const bottom = mounts[cad.codes[0]];
  return bottom?.base === 'M6' || !!bottom?.slot || bottom?.kind === 'base' || !!boardPattern(cad);
}

export function looseOnly(cad) {
  const part = mounts[cad.codes[0]];
  return !tapAt(cad, 0) && (!part || (part.kind === 'holder' && !part.base && !part.slot));
}

export function worldPoint(p, x, z) {
  const a = (p.angle * Math.PI) / 180;
  return { x: p.x + x * Math.cos(a) + z * Math.sin(a), y: p.y + x * Math.sin(a) - z * Math.cos(a) };
}

export function opticalLayout(layout) {
  return layout
    .filter((p) => p.type !== 'hardware')
    .map((p) => {
      if (!p.cad) return p;
      const { center, opening, top } = stack(p.cad);
      const angle = p.angle + top.angle + (p.cad.yaw ?? 0);
      const face = top.part.faceOffset ?? 0;
      const pos = worldPoint(p, top.x, top.z);
      return {
        ...p,
        ...worldPoint({ ...pos, angle }, face, 0),
        angle,
        height: center,
        clearDiameter: opening,
        outerDiameter: top.part.diameter,
      };
    });
}
