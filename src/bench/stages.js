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

// A center tap is a reference for the pattern, never a substitute for the four screws.
export function boltOffsets(pattern, thread) {
  if (pattern.thread && pattern.thread !== thread) return null;
  if (thread !== 'M6' && thread !== '1/4-20') return null;
  const pitch = thread === 'M6' ? 25 : 25.4;
  const spacing = Math.round(pattern.spacing / pitch) * pitch;
  const offset = Math.abs(spacing - pattern.spacing) / Math.SQRT2;
  if (offset > (pattern.clearance - (thread === 'M6' ? 6 : 6.35)) / 2) return null;
  return square(spacing / 2);
}

export function boltPattern(parent, center, pattern) {
  const offsets = boltOffsets(pattern, center.type);
  if (!offsets) return null;
  const holes = offsets.map(([x, z]) =>
    parent.sockets.find(
      (s) =>
        s.type === center.type &&
        s.y === center.y &&
        Math.hypot(s.x - center.x - x, s.z - center.z - z) < 0.001,
    ),
  );
  return holes.every(Boolean) ? { holes, depth: 0, screw: '4 × ' + center.type } : null;
}
