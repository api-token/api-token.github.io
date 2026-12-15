import { Euler, Quaternion, Vector3 } from 'three';
import { parts, joint, threads } from '../mechanics/joints.js';
import { mountingFrame } from '../mechanics/cad.js';
import { stages, boltOffsets, boltPattern } from './stages.js';
import { breadboards } from './breadboards.js';
import { rails, carrierJoint } from './rails.js';
import { cageProfiles, axialJoint, rodAssembly } from './cages.js';
import { quarterTurn, stageMounts } from './stageMounts.js';
import { flexureMounts } from './flexureMounts.js';
import { supports, supportJoint } from './supports.js';
import { fixedMounts } from './fixedMounts.js';
import { accessoryMounts } from './accessoryMounts.js';
import { postHolders } from './postHolders.js';
import { posts } from './posts.js';
import { postMounts } from './postMounts.js';
import { mirrorMounts } from './mirrorMounts.js';
import { validTravel } from './travel.js';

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
  BS013: 25.4,
  PBS251: 25.4,
  CPS635R: 11,
  SM1D25: 25,
  'BT610/M': 11,
  // The DET36A2 sensor is 3.6 mm square and the EO-PM clear aperture Ø2 mm.
  // Both keep the earlier heads' aperture, so a 10 mm example beam is not clipped.
  DET36A2: 22.9108,
  'EO-PM-NR-C1': 22.9108,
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
  // Neither has a hosted model. The DET36A2 sensor is flush with the front of
  // the 49.8 mm wide housing, 25.0 mm above and 10.7 mm ahead of the bottom
  // tap, which takes 8-32 or M4. The EO-PM input is 15.5 mm above the base
  // and centered along the 66 mm flange, over the 1/4"-20 tap.
  DET36A2: {
    kind: 'mount',
    name: 'Si biased detector',
    head: 'detector',
    base: 'M4',
    center: 25,
    faceOffset: 10.7,
    diameter: 49.8,
    sockets: [],
  },
  'EO-PM-NR-C1': {
    kind: 'mount',
    name: 'Electro-optic phase modulator',
    head: 'phase',
    base: '1/4-20',
    center: 15.5,
    diameter: 31.8,
    sockets: [],
  },
  // Neither cube has a hosted model. Each rests in a cube seat of its size,
  // with the 35.921 mm diagonal splitting plane facing +X.
  BS013: {
    kind: 'mount',
    name: 'Beamsplitter cube, 1″',
    head: 'splitter',
    size: 25.4,
    center: 12.7,
    diameter: 35.921,
    sockets: [],
  },
  PBS251: {
    kind: 'mount',
    name: 'Polarizing beamsplitter cube, 1″',
    head: 'pbs',
    size: 25.4,
    center: 12.7,
    diameter: 35.921,
    sockets: [],
  },
});

Object.assign(
  mounts,
  posts,
  postHolders,
  postMounts,
  mirrorMounts,
  stageMounts,
  flexureMounts,
  supports,
  accessoryMounts,
  fixedMounts,
);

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
// A catalog optic is its own SKU. The imperial BT610 stays plain hardware.
for (const code of Object.keys(openings)) {
  if (!code.endsWith('/M') || mounts[code].head) continue;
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
    slot: true,
    origin: [-25, code === 'BA1/M' ? -5 : 0, 0],
    sockets: [
      { x: 25, y: 10, z: 0, type: 'counterbore', threads: ['M6', '1/4-20'], label: 'Center' },
    ],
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

Object.assign(mounts, breadboards, rails);
Object.assign(mounts, cageProfiles(mounts));

export const cellOptics = ['lens', 'polarizer', 'quarter', 'half'];
// The example mirrors turn beams on the post axis. No catalog mount puts a
// mirror face there, so this one is drawn at the LMR1/M axis height.
mounts['head:mirror'] = {
  kind: 'mount',
  head: 'mirror',
  base: 'M4',
  center: mounts['LMR1/M'].center,
  diameter: mounts['LMR1/M'].diameter,
  sockets: [],
};
openings['head:mirror'] = openings['LMR1/M'];

// Illustrated heads have no catalog code or model.
export const synthetic = (code) => code.startsWith('head:');

export function mountOptics({ top, opening }) {
  if (!opening || top.part.head) return [];
  if (top.part.clearance) return ['mirror'];
  // Keep the illustrated one-inch filters and plates on one-inch seats.
  return opening === openings['LMR1/M'] ? cellOptics : ['lens'];
}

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
  const code = cad.codes.at(-1);
  if (!Object.hasOwn(openings, code) || mounts[code].head) return cad;
  const yaw = ((Math.random() < 0.5 ? -1 : 1) * (5 + Math.floor(Math.random() * 26))) / 10;
  return { ...cad, yaw };
}

function supportedPattern(parent, part, port, turn) {
  const socket = parent.sockets[port];
  if (part.referenceBoard && (parent.kind !== 'breadboard' || socket.y <= part.rest)) return null;
  if (part.pinSpacing && (parent.dowelSpacing !== part.pinSpacing || port !== 0 || turn % 180))
    return null;
  const pair = boltPattern(parent, socket, part.pattern, turn);
  if (part.stackOn) {
    if (!pair || parent !== mounts[part.stackOn] || port !== 0 || turn) return null;
    return { ...pair, claims: parent.sockets, locked: true };
  }
  if (!pair || !(part.overhang || part.relief)) return pair;
  if (parent.kind !== 'breadboard' || socket.y <= part.rest) return null;
  if (part.relief) {
    const [x, z] = quarterTurn(part.relief, turn);
    const radius = Math.hypot(pair.seat.x + x, pair.seat.z + z) + part.relief[2];
    return radius < parent.accessRadius ? pair : null;
  }
  // The drive or plug hangs below the foot. Its inner edge must clear the support.
  const [x, z] = quarterTurn(part.overhang, turn);
  const clear = (offset, center, span) => Math.sign(offset) * (center + offset) > span / 2;
  return clear(x, pair.seat.x, parent.width) || clear(z, pair.seat.z, parent.length) ? pair : null;
}

export function connection(parent, code, tap, port = 0, turn = 0, taken, inlet = null) {
  const part = tap ? { base: tap.type } : mounts[code];
  const socket = parent?.sockets[port];
  if (!part || !socket || parent.kind === 'board') return null;
  if (inlet != null && socket.type !== 'thread') return null;
  if (
    part.rim &&
    (parent.kind !== 'breadboard' ||
      Math.abs(socket.x) + part.rim > parent.width / 2 ||
      Math.abs(socket.z) + part.rim > parent.length / 2 ||
      (parent.accessRadius && Math.hypot(socket.x, socket.z) < parent.accessRadius + part.rim))
  )
    return null;
  if (part.sockets?.[0]?.type === 'fork' && parent.kind !== 'breadboard') return null;
  // A cube rests only in a seat of its own size and turns with the platform.
  if (part.size || socket.type === 'cubeSeat')
    return socket.type === 'cubeSeat' && part.size === socket.size
      ? { locked: true, depth: 0, screw: 'Clamping arm' }
      : null;
  if (socket.type === 'dovetail') return carrierJoint(parent, socket, part);
  const axial = axialJoint(parent, socket, part, taken, inlet);
  if (axial !== undefined) return axial;
  const fit = supportJoint(socket, code, part);
  if (fit !== undefined) return fit;
  if (part.pattern) return supportedPattern(parent, part, port, turn);
  if (socket.type === 'rsClamp') {
    if (part.shaft !== 'RS') return null;
    const depth = Math.min(parent.depth, part.length - 3);
    return depth >= socket.minimum ? { depth, screw: 'Flexure clamp' } : null;
  }
  if (part.pillarOnly)
    return parent.shaft === 'RS' && socket.y > part.rest && ['M6', '1/4-20'].includes(socket.type)
      ? { depth: 0, screw: socket.type + ' cap screw through center bore' }
      : null;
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
  const bottom = mounts[cad.codes[0]];
  if (bottom?.overhang || bottom?.relief || bottom?.pinSpacing) return null;
  if (bottom?.deckHoles) return bottom.deckHoles;
  const pattern = bottom?.pattern;
  const holes = pattern && boltOffsets(pattern, 'M6');
  if (holes && holes.some(([x, z]) => (x - holes[0][0]) % pitch || (z - holes[0][1]) % pitch))
    return null;
  return holes;
}

const radians = Math.PI / 180;
const up = new Vector3(0, 1, 0);
const yawRotation = (degrees) => new Quaternion().setFromAxisAngle(up, degrees * radians);

// The fixed body and its carriage each have a pose in the assembly frame.
// Translation follows the base axes. Pitch lifts +X and roll lifts -Z.
function carriagePose(item) {
  const { x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0 } = item.travel;
  const swing = new Quaternion().setFromEuler(
    new Euler(roll * radians, yaw * radians, pitch * radians, 'YZX'),
  );
  const origin = new Vector3(x, y, z);
  const tap = stageMounts[item.code]?.sockets[0];
  if (tap && (pitch || roll || item.code.startsWith('TTR001'))) {
    // Approximate the pivot at the center of the tap plane. TTR001's
    // mounting origin is a corner bolt. GNL has no center tap.
    const pivot = item.code.startsWith('GNL') ? new Vector3(0, tap.y, 0) : new Vector3().copy(tap);
    origin.add(pivot).sub(pivot.applyQuaternion(swing));
  }
  origin.applyQuaternion(item.rotation).add(item);
  return { ...origin, rotation: swing.premultiply(item.rotation) };
}

export function applyItemPose(mesh, item, carriage = false) {
  const pose = carriage && item.carriage ? item.carriage : item;
  mesh.position.applyQuaternion(pose.rotation).add(pose);
  mesh.quaternion.premultiply(pose.rotation);
}

export function seatPosition(parent, { x = 0, y = 0, z = 0 }) {
  const pose = parent.carriage ?? parent;
  return new Vector3(x, y, z).applyQuaternion(pose.rotation).add(pose);
}

export function carriageAngle(item) {
  return item.angle + (item.travel?.yaw ?? 0);
}

// Legacy stacks omit parents entirely. New branches reference an earlier
// item by index, keeping the saved layout ordered and cycle-free.
export const assemblyLimit = 48;
const parentOf = (cad, i) => cad.parents?.[i - 1] ?? i - 1;

// `taken` holds the child's own sockets that its upper parts already occupy.
export function availableJoint(parent, code, tap, port, turn = 0, editing = -1, taken, inlet = null) {
  const pair = connection(parent.part, code, tap, port, turn, taken, inlet);
  if (!pair) return null;
  const socket = parent.part.sockets[port];
  let claims = pair.claims ?? [socket];
  if (pair.span && (editing < 0 || socket.type === 'cage')) {
    // Rod sets and rails are continuous. A new plate starts at the far
    // end of the last open gap. Carriers start at the selected mark.
    const radius = pair.span / 2;
    const slide = pair.slide;
    for (const occupied of parent.spans ?? []) {
      if (
        occupied.index === editing ||
        Math.abs(occupied.x - slide.initial) >= radius + occupied.radius - 1e-6
      )
        continue;
      if (socket.type === 'cage') slide.initial = occupied.x - occupied.radius - radius;
      else return null;
    }
    if (slide.initial < slide.minimum - 1e-6) return null;
    slide.initial = Math.max(slide.initial, slide.minimum);
    if (socket.type === 'cage') pair.target = { ...socket, x: slide.initial };
  }
  // Keep adjacent cylindrical posts from overlapping on dense tap grids.
  const part = !tap && mounts[code];
  const radius =
    part?.footRadius ??
    (part?.kind === 'post'
      ? 6.35
      : part?.shaft === 'RS' || (part?.kind === 'riser' && /^RS[.\d]+P/.test(code))
        ? code.endsWith('/M')
          ? 12.5
          : 12.7
        : part?.kind === 'holder' && /^PH/.test(code) && part.base
          ? 12.5
          : 0);
  const feet = [];
  if (radius && (socket.type === 'counterbore' || Object.hasOwn(threads, socket.type)))
    feet.push({ x: socket.x, y: socket.y, z: socket.z, radius });
  // An offset base also covers any tap under its post or sleeve.
  const post = (part?.slot || part?.captive) && part.sockets[0];
  if (post && (post.x || post.z)) {
    const seat = pair.seat ?? socket;
    const at = seatPosition({ ...seat, rotation: yawRotation(pair.angle ?? turn) }, post);
    const span = post.type === 'miniClamp' ? 6 : 12.5;
    const covered = parent.part.sockets.filter(
      (s) =>
        s !== socket &&
        Math.abs(s.y - seat.y) < 1e-4 &&
        Math.hypot(s.x - at.x, s.z - at.z) < span - 1e-5,
    );
    if (covered.length) claims = [...claims, ...covered];
    feet.push({ x: at.x, y: seat.y, z: at.z, radius: span });
  }
  for (const foot of feet) {
    if (
      parent.feet?.some(
        (f) =>
          f.index !== editing &&
          Math.abs(f.y - foot.y) < 1e-4 &&
          Math.hypot(f.x - foot.x, f.z - foot.z) < f.radius + foot.radius - 1e-5,
      )
    )
      return null;
  }
  if (feet.length) pair.feet = feet;
  if (claims.some((s) => parent.used.has(s) && parent.used.get(s) !== editing)) return null;
  return { ...pair, claims, seat: pair.seat ?? socket };
}

// Rotating a two-bolt joint can swap the first and second fasteners.
// Prefer the current set of holes. Never jump to a distant free pattern.
export function rotatedPort(parent, upper, turn) {
  const holes = upper.pair.holes;
  if (!holes || upper.pair.locked) return upper.port;
  let fallback = -1;
  const ports = new Set([upper.port, ...holes.map((s) => parent.part.sockets.indexOf(s))]);
  for (const port of ports) {
    const fit = availableJoint(parent, upper.code, undefined, port, turn, upper.index);
    if (!fit) continue;
    if (fit.holes.every((s) => holes.includes(s))) return port;
    if (fallback < 0) fallback = port;
  }
  return fallback;
}

export function stack(cad) {
  const items = [];
  function add(item) {
    item.travel = cad.travel?.[item.index] ?? undefined;
    if (item.travel) item.carriage = carriagePose(item);
    items.push(item);
  }
  let maxDepth = 0;
  const first = boardPattern(cad)?.[0];
  for (const [index, code] of cad.codes.entries()) {
    let part = definition(cad, index);
    const used = new Map();
    if (!index) {
      // An odd number of grid intervals puts the center between two taps.
      const offset = (n) => (Math.abs(n % pitch) === pitch / 2 ? pitch / 2 : 0);
      const spansDeck =
        part?.kind === 'breadboard' &&
        (part.width === 2 * deckBounds.x || part.length === 2 * deckBounds.y);
      const [x, z] = first
        ? first.map(offset)
        : spansDeck
          ? [deckBounds.center, -deckBounds.center]
          : [0, 0];
      add({
        code,
        part,
        index,
        used,
        x,
        z,
        y: part?.rest ?? 0,
        angle: 0,
        rotation: new Quaternion(),
      });
      continue;
    }
    const parentIndex = parentOf(cad, index);
    const parent = items[parentIndex];
    const port = cad.ports?.[index - 1] ?? 0;
    const turn = cad.turns?.[index - 1] ?? 0;
    const inlet = cad.inlets?.[index - 1] ?? null;
    const pair = availableJoint(parent, code, tapAt(cad, index), port, turn, index, undefined, inlet);
    if (!pair || (pair.locked && turn)) throw Error('Incompatible mounting points.');
    for (const s of pair.claims) parent.used.set(s, index);
    for (const foot of pair.feet ?? []) (parent.feet ??= []).push({ ...foot, index });
    for (const s of pair.inlets ?? []) used.set(s, parentIndex);
    if (part?.kind === 'rod') part = rodAssembly(parent, part, pair, items);
    const jointAngle = pair.angle ?? turn;
    const frame = parent.carriage ?? parent;
    let insertion;
    const seat = { ...pair.seat };
    const saved = cad.depths?.[index - 1];
    if (pair.depth || pair.slide) {
      const { minimum, maximum, initial, axis, label } = pair.slide ?? {
        minimum: seat.minimum ?? 10,
        maximum: pair.depth,
        initial: pair.depth,
        axis: 'y',
      };
      const depth = saved ?? (maxDepth ? undefined : cad.depth) ?? initial;
      if (!Number.isFinite(depth) || depth < minimum || depth > maximum)
        throw Error('Check insertion depth or joint position.');
      maxDepth = maximum;
      insertion = { minimum, maximum, depth, label };
      seat[axis] += pair.slide ? depth : -depth;
    } else if (saved != null) throw Error('No adjustment at this joint.');
    if (pair.span) {
      const radius = pair.span / 2;
      const spans = (parent.spans ??= []);
      if (spans.some((s) => Math.abs(s.x - seat.x) < s.radius + radius - 1e-6))
        throw Error('Overlapping parts on the same rail or cage.');
      spans.push({ index, x: seat.x, radius });
      spans.sort((a, b) => b.x - a.x);
    }
    add({
      code,
      part,
      index,
      parentIndex,
      port,
      pair,
      used,
      ...seatPosition(parent, seat),
      angle: carriageAngle(parent) + jointAngle,
      rotation: yawRotation(jointAngle).premultiply(frame.rotation),
      insertion,
    });
  }
  const top = items.at(-1);
  // A clamped source keeps its aperture. A clamped mount is not an optic seat.
  const opening =
    top.part && Object.hasOwn(openings, top.code) && (top.part.head || !top.pair?.locked)
      ? openings[top.code]
      : undefined;
  const center = opening ? aperturePose(cad, { top }).height : null;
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
    cad.codes.length > assemblyLimit ||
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
    cad.parents !== undefined &&
    (!Array.isArray(cad.parents) ||
      cad.parents.length !== cad.codes.length - 1 ||
      !cad.parents.every((v, i) => Number.isInteger(v) && v >= 0 && v <= i))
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
    cad.inlets !== undefined &&
    (!Array.isArray(cad.inlets) ||
      cad.inlets.length !== cad.codes.length - 1 ||
      !cad.inlets.every((v) => v === null || (Number.isInteger(v) && v >= 0)))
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
          (tapAt(cad, i + 1) || !mounts[cad.codes[i + 1]]?.pattern || turn % 90 === 0),
      ))
  )
    return false;
  if (
    cad.travel !== undefined &&
    (!Array.isArray(cad.travel) ||
      cad.travel.length !== cad.codes.length ||
      !cad.travel.some(Boolean) ||
      !cad.travel.every((travel, i) => validTravel(cad.codes[i], travel)))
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
    if (
      cad.yaw !== undefined &&
      (!opening || top.pair?.locked || !Number.isFinite(cad.yaw) || Math.abs(cad.yaw) > 180)
    )
      return false;
    if (top.part?.head) return p.type === top.part.head;
    if (p.type === 'hardware') return true;
    // Older saved boards allowed any optical role on a lens cell.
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

// Saved layouts could only give a custom face to a part without a built-in
// profile. Preserve those exact joints on reload for every later profile.
const builtIn = new Set([
  ...Object.keys(parts),
  'KM100',
  'KM100-E02',
  'KS1',
  'CP33/M',
  'BA1/M',
  'BA1L/M',
  ...[40, 200, 250, 300].map((n) => 'TR' + n + '/M'),
  ...[1, 1.5, 3, 4, 6, 8, 10, 12].map((n) => 'TR' + n),
  ...[25, 50, 75, 100].map((n) => 'RS' + n + '/M'),
]);
function canUseSavedTap(code) {
  return !builtIn.has(code);
}

export const wrap = (angle) => Number(((((angle % 360) + 540) % 360) - 180).toFixed(6));

export function attach(base, child, port, parentIndex = base.cad?.codes.length - 1) {
  const a = base.cad;
  let b = child.cad;
  if (!a || !b || base.type !== 'hardware' || a.tap || b.face !== undefined) return null;
  const parent = stack(a).items[parentIndex];
  if (!parent?.part || a.codes.length + b.codes.length > assemblyLimit) return null;
  const other = reversed(b);
  const taken = new Set(stack(b).items[0].used.keys());
  const matches = (cad, i) =>
    availableJoint(parent, cad.codes[0], tapAt(cad, 0), i, child.angle, -1, taken);
  if (port === undefined)
    port = parent.part.sockets.findIndex((_, i) => matches(b, i) || (other && matches(other, i)));
  let match = matches(b, port);
  if (!match) {
    if (!other) return null;
    match = matches(other, port);
    if (!match) return null;
    b = other;
  }
  const codes = [...a.codes, ...b.codes];
  const ports = (c) => c.ports ?? Array(c.codes.length - 1).fill(0);
  const cad = { ...a, ...b, codes, ports: [...ports(a), port, ...ports(b)] };
  if (!cad.ports.some(Boolean)) delete cad.ports;
  const turns = (c) => c.turns ?? Array(c.codes.length - 1).fill(0);
  if (a.parents || b.parents || parentIndex !== a.codes.length - 1) {
    const parents = (c, offset) => c.codes.slice(1).map((_, i) => offset + parentOf(c, i + 1));
    cad.parents = [...parents(a, 0), parentIndex, ...parents(b, a.codes.length)];
  }
  const locked = match.locked;
  const isMount = !locked && Object.hasOwn(openings, b.codes[0]) && b.codes.length === 1;
  const turn = isMount || locked ? 0 : child.angle;
  const previous = turns(a).slice();
  // Once the mount carries hardware its yaw belongs to its own joint.
  if (a.yaw && previous.length) previous[previous.length - 1] = wrap(previous.at(-1) + a.yaw);
  if (a.turns || b.turns || turn || previous.some(Boolean))
    cad.turns = [...previous, turn, ...turns(b)];
  if (b.yaw === undefined || (locked && b.codes.length === 1)) delete cad.yaw;
  if (a.inlets || b.inlets || match.inlet != null) {
    const inlets = (c) => c.inlets ?? Array(c.codes.length - 1).fill(null);
    cad.inlets = [...inlets(a), match.inlet ?? null, ...inlets(b)];
  }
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
  if (a.travel || b.travel) {
    const travel = (c) => c.travel ?? Array(c.codes.length).fill(null);
    cad.travel = [...travel(a), ...travel(b)];
  }
  if (isMount && (child.angle || b.yaw !== undefined)) {
    const relative = child.angle + (b.yaw ?? 0) - base.angle - carriageAngle(parent);
    cad.yaw = wrap(relative);
  }
  const angle = a.codes.length === 1 && a.yaw ? wrap(base.angle + a.yaw) : base.angle;
  const next = { ...child, id: base.id, x: base.x, y: base.y, angle, cad };
  return validMount(next) ? next : null;
}

export function attachDroppingSupport(base, child, port, parentIndex) {
  const { items } = stack(child.cad);
  for (let i = 0; i < items.length; i++) {
    const upper = i ? { ...child, cad: subset(child.cad, items.slice(i)) } : child;
    const next = attach(base, upper, port, parentIndex);
    if (next) return next;
  }
  return null;
}

function subset(cad, group) {
  const next = { codes: group.map((item) => item.code) };
  if (!group.length) return next;
  const children = group.slice(1);
  const indices = new Map(group.map((item, i) => [item.index, i]));
  const parents = children.map((item) => indices.get(item.parentIndex));
  if (parents.some((v, i) => v !== i)) next.parents = parents;
  for (const key of ['taps', 'travel']) {
    const values = cad[key] && group.map((item) => cad[key][item.index]);
    if (values?.some(Boolean)) next[key] = values;
  }
  for (const key of ['ports', 'turns', 'inlets']) {
    const values = cad[key] && children.map((item) => cad[key][item.index - 1]);
    if (values?.some((v) => (key === 'inlets' ? v != null : !!v))) next[key] = values;
  }
  const prefix = group.at(-1).index === group.length - 1;
  const depths = children.map((item) =>
    prefix ? cad.depths?.[item.index - 1] : (item.insertion?.depth ?? null),
  );
  if (depths.some((v) => v != null)) next.depths = depths;
  if (prefix && cad.depth !== undefined && children.some((item) => item.insertion))
    next.depth = cad.depth;
  if (group.at(-1).index === cad.codes.length - 1) {
    if (cad.tap) next.tap = cad.tap;
    if (cad.yaw !== undefined) next.yaw = cad.yaw;
    return next;
  }
  // An optical mount on top again keeps its clocking as a yaw.
  const last = next.codes.length - 2;
  if (next.turns?.[last] && Object.hasOwn(openings, next.codes.at(-1))) {
    next.yaw = next.turns[last];
    next.turns[last] = 0;
    if (!next.turns.some(Boolean)) delete next.turns;
  }
  return next;
}

export function detachTop(cad) {
  return subset(cad, stack(cad).items.slice(0, -1));
}

export function splitComponent(p, index) {
  if (index === 0) return { copy: structuredClone(p), copyIndex: 0, remaining: null };
  const { items, top } = stack(p.cad);
  function supports(item) {
    const parent = items[item.parentIndex];
    if (parent.part?.kind !== 'rod' || !parent.part.cage) return [item.parentIndex];
    const plate = items[parent.parentIndex];
    return parent.part.cage.holes.map((hole) => plate.used.get(hole));
  }
  const branch = new Set([index]);
  const included = new Set([index]);
  for (const item of items.slice(index + 1)) {
    const parents = supports(item);
    if (!parents.some((i) => branch.has(i))) continue;
    branch.add(item.index);
    included.add(item.index);
    for (const i of parents) included.add(i);
  }
  const kept = items.filter((item) => !branch.has(item.index));
  const entry = (group) => {
    const root = group[0];
    const angle = root.index ? wrap(p.angle + root.angle) : p.angle;
    const part = group.at(-1) === top ? p : { id: p.id, type: 'hardware', x: p.x, y: p.y };
    return { ...part, angle, cad: subset(p.cad, group) };
  };
  let selected = items.filter((item) => included.has(item.index));
  let copy = entry(selected);
  while (selected[0].index) {
    const root = selected[0];
    const tilted = Math.hypot(root.rotation.x, root.rotation.z) > 1e-9;
    const needsHolder =
      root.index !== index && root.insertion && items[root.parentIndex].part.kind === 'holder';
    if (
      !tilted &&
      !needsHolder &&
      onBoard(copy.cad) &&
      (!boardPattern(copy.cad) || copy.angle % 90 === 0) &&
      validMount(copy)
    )
      break;
    for (const i of supports(root)) included.add(i);
    selected = items.filter((item) => included.has(item.index));
    copy = entry(selected);
  }
  return {
    copy: structuredClone(copy),
    copyIndex: selected.indexOf(items[index]),
    remaining: entry(kept),
    parentIndex: items[index].parentIndex,
  };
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
  return (
    !tapAt(cad, 0) &&
    (!part ||
      ((part.platformOnly || ['holder', 'breadboard', 'riser'].includes(part.kind)) &&
        !part.base &&
        !part.slot &&
        !part.pattern &&
        !part.deckHoles))
  );
}

export function worldPoint(p, x, z) {
  const a = (p.angle * Math.PI) / 180;
  return { x: p.x + x * Math.cos(a) + z * Math.sin(a), y: p.y + x * Math.sin(a) - z * Math.cos(a) };
}

// The aperture is in the assembly frame. The optical heads and the
// tracer use this pose, including any offset or rotation from a stage.
export function aperturePose(cad, { top }) {
  const angle = top.angle + (cad.yaw ?? 0);
  const rotation = yawRotation(cad.yaw ?? 0).premultiply(top.rotation);
  const face = new Vector3(top.part.faceOffset ?? 0, top.part.center, 0)
    .applyQuaternion(rotation)
    .add(top);
  return { x: face.x, z: face.z, height: face.y, angle, rotation };
}

export function mirrorAdjustment({ tip = 0, tilt = 0 }, { top, opening }) {
  const scale = opening / 22.9108;
  const base = Math.min(22, top.part.center / scale);
  const pivot = new Vector3(-8, 5.5 - base, 18);
  const rotation = new Quaternion().setFromEuler(
    new Euler(0, tilt * Math.PI / 180, tip * Math.PI / 180, 'YZX'),
  );
  const shift = pivot.clone().negate().applyQuaternion(rotation).add(pivot).multiplyScalar(scale);
  return { pivot, rotation, shift };
}

export function opticalLayout(layout) {
  return layout
    .filter((p) => p.type !== 'hardware')
    .map((p) => {
      if (!p.cad) return p;
      const assembly = stack(p.cad);
      const pose = aperturePose(p.cad, assembly);
      if (p.type === 'mirror' && (p.tip || p.tilt)) {
        const { shift, rotation } = mirrorAdjustment(p, assembly);
        shift.applyQuaternion(pose.rotation);
        pose.rotation.multiply(rotation);
        pose.x += shift.x;
        pose.z += shift.z;
        pose.height += shift.y;
      }
      // Convert Y-up model coordinates to board x, y, height. The width
      // direction (-Z locally) also carries the roll of the polarization axis.
      const orientation = pose.rotation.premultiply(yawRotation(p.angle));
      const n = new Vector3(1, 0, 0).applyQuaternion(orientation);
      const u = new Vector3(0, 0, -1).applyQuaternion(orientation);
      const roll = Math.atan2(u.y, up.clone().applyQuaternion(orientation).y);
      return {
        ...p,
        ...worldPoint(p, pose.x, pose.z),
        frame: { nx: n.x, ny: -n.z, nz: n.y, ux: u.x, uy: -u.z, uz: u.y, roll },
        angle: p.angle + pose.angle,
        height: pose.height,
        clearDiameter: assembly.opening,
        outerDiameter: assembly.top.part.diameter,
      };
    });
}
