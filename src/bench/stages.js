import { stageBoltOffsets } from './stageMounts.js';

// Datum at the center of the base, Y up. Pitches and seats are from the
// DTS25/50, RP01 and RP005 drawings, with origins in the STEP coordinate frame.
const grid = (xs, zs) => xs.flatMap((x) => zs.map((z) => [x, z]));
const square = (half) => grid([-half, half], [-half, half]);
const taps = (points, y, type) =>
  points.map(([x, z]) => ({
    x,
    y,
    z,
    type,
    label: x || z ? [x, -z].map((n) => +n.toFixed(2)).join(', ') + ' mm' : 'Center',
  }));

export const stages = {};
for (const metric of [true, false]) {
  const suffix = metric ? '/M' : '';
  const pitch = metric ? 25 : 25.4;
  const large = metric ? 'M6' : '1/4-20';
  const small = metric ? 'M4' : '8-32';
  const half = pitch / 2;
  const quarter = pitch / 4;
  for (const travel of [25, 50]) {
    const row = [0, -pitch, pitch];
    const holes = [...grid(row, row), ...square(half)];
    if (travel === 50) holes.push(...grid([-half, half], [-3 * half, 3 * half]));
    stages['DTS' + travel + suffix] = {
      kind: 'stage',
      name: travel + ' mm dovetail translation stage',
      origin: travel === 25 ? [-37.5, -59.38107, -7.75] : [6.3, 0, 0],
      rotateX: 90,
      // Ø7.5 clearances at ±25.3 fit both 50 and 50.8 mm squares.
      pattern: { spacing: 50.6, clearance: 7.5 },
      sockets: taps(holes, 20, large),
    };
  }
  const height = metric ? 16.129 : 16.1163;
  stages['RP01' + suffix] = {
    kind: 'stage',
    name: 'Ø2″ manual rotation stage',
    origin: metric ? [31.115, 31.115, -15.494] : [-17.94184, 2.19048, 0.23248],
    rotateX: -90,
    pattern: { spacing: 2 * pitch, clearance: 6.731, thread: large },
    sockets: [
      ...taps([[0, 0]], height, large),
      ...taps(
        [
          [-half, 0],
          [half, 0],
          [0, -half],
          [0, half],
        ],
        height,
        small,
      ),
    ],
  };
  stages['RP005' + suffix] = {
    kind: 'stage',
    name: 'Ø1″ manual rotation stage',
    origin: [0, 0, 0],
    pattern: { spacing: pitch, clearance: 6.731, thread: large },
    sockets: [
      ...taps([[0, 0]], 17.018, large),
      ...taps(grid([-quarter, 0, quarter], [-quarter, quarter]), 17.018, metric ? 'M3' : '4-40'),
    ],
  };
}

// A center tap is a reference for the pattern, never a substitute for the fasteners.
export function boltOffsets(pattern, thread, turn = 0) {
  if (pattern.offsets) return stageBoltOffsets(pattern, thread, turn);
  if (pattern.thread && pattern.thread !== thread) return null;
  if (thread !== 'M6' && thread !== '1/4-20') return null;
  const pitch = thread === 'M6' ? 25 : 25.4;
  const spacing = Math.round(pattern.spacing / pitch) * pitch;
  const offset = Math.abs(spacing - pattern.spacing) / Math.SQRT2;
  if (offset > (pattern.clearance - (thread === 'M6' ? 6 : 6.35)) / 2) return null;
  return square(spacing / 2);
}

// Large grids can have over a thousand seats. Index once when finding
// every valid drop position for a pattern.
const grids = new WeakMap();
function socketAt(parent, seat, dx, dz) {
  const { type, y } = seat;
  const x = seat.x + dx,
    z = seat.z + dz;
  if (parent.kind !== 'breadboard')
    return parent.sockets.find(
      (s) => s.type === type && s.y === y && Math.hypot(s.x - x, s.z - z) < 0.001,
    );
  const key = (x, z, type) => [Math.round(x * 1000), Math.round(z * 1000), type].join(',');
  if (!grids.has(parent.sockets))
    grids.set(parent.sockets, new Map(parent.sockets.map((s) => [key(s.x, s.z, s.type), s])));
  return grids.get(parent.sockets).get(key(x, z, type));
}

export function boltPattern(parent, center, pattern, turn = 0) {
  const offsets = boltOffsets(pattern, center.type, turn);
  if (!offsets) return null;
  // A breadboard has no center tap between adjacent holes. Start with the
  // first fastener there, just as on the main table.
  const [dx, dz] = parent.kind === 'breadboard' ? offsets[0] : [0, 0];
  const seat = { ...center, x: center.x - dx, z: center.z - dz };
  const holes = offsets.map(([x, z]) => socketAt(parent, seat, x, z));
  if (!holes.every(Boolean)) return null;
  const xs = holes.map((h) => h.x),
    zs = holes.map((h) => h.z);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minZ = Math.min(...zs),
    maxZ = Math.max(...zs);
  const claims = parent.sockets.filter(
    (s) => s.y === center.y && s.x >= minX && s.x <= maxX && s.z >= minZ && s.z <= maxZ,
  );
  return { seat, holes, claims, depth: 0, screw: holes.length + ' × ' + center.type };
}
