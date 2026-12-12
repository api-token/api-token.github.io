const tap = (x, y, z, type = 'M4', label = type) => ({ x, y, z, type, label });

export const board = 'MB1015/M';
export const parts = {};
for (const [code, pitch, type] of [
  [board, 25, 'M6'],
  ['MB4', 25.4, '1/4-20'],
]) {
  parts[code] = {
    name: code === board ? '150 × 100 mm breadboard' : '6 × 4 in breadboard',
    kind: 'board',
    pitch,
    origin: [0, 12.7, 0],
    sockets: Array.from({ length: 24 }, (_, i) => {
      const col = i % 6,
        row = Math.floor(i / 6);
      return tap(pitch * (col - 2.5), 0, pitch * (row - 1.5), type, 'ABCD'[row] + (col + 1));
    }),
  };
}

export const threads = {
  M3: { diameter: 3, pitch: 0.5, length: 6, label: 'M3 × 6', bores: [2.5, 3] },
  M4: { diameter: 4, pitch: 0.7, length: 10, label: 'M4 × 10', bores: [3.3, 4] },
  M6: { diameter: 6, pitch: 1, length: 10, label: 'M6 × 10', bores: [5, 6] },
  '4-40': { diameter: 2.8448, pitch: 25.4 / 40, length: 6.35, label: '4-40 × ¼″', bores: [2.26, 2.8448] },
  '8-32': { diameter: 4.1656, pitch: 25.4 / 32, length: 9.525, label: '8-32 × ⅜″', bores: [3.4544, 4.1656] },
  '1/4-20': { diameter: 6.35, pitch: 25.4 / 20, length: 9.525, label: '¼-20 × ⅜″', bores: [5.1054, 6.35] },
};

for (const [length, depth] of [
  [20, 14],
  [30, 23.9],
  [40, 33.9],
  [50, 43.2],
  [75, 68.2],
  [100, 93.1],
]) {
  parts['PH' + length + '/M'] = {
    name: length + ' mm post holder',
    kind: 'holder',
    base: 'M6',
    length,
    depth,
    sockets: [tap(0, length, 0, 'clamp', 'Ø12.7 mm clamp')],
  };
}
for (const length of [20, 30, 50, 75, 100, 150]) {
  parts['TR' + length + '/M'] = {
    name: length + ' mm post',
    kind: 'post',
    base: 'M6',
    length,
    sockets: [tap(0, length, 0, 'stud', 'M4 stud')],
  };
}
parts.PH2 = {
  ...parts['PH50/M'],
  base: '1/4-20',
  name: '2″ post holder',
  length: 50.8,
  depth: 43.9,
  sockets: [tap(0, 50.8, 0, 'clamp', 'Ø12.7 mm clamp')],
};
parts.TR2 = {
  name: '2″ post',
  kind: 'post',
  base: '1/4-20',
  length: 50.8,
  sockets: [tap(0, 50.8, 0, 'stud', '8-32 stud')],
};
for (const [code, x0, z0, half, smallL, smallR, base, small] of [
  ['MS1/M', 0.07243, -0.13663, 6.2484, -5.6515, 5.6515, 'M4', 'M3'],
  ['MS1', 0.10007, -0.00026, 6.35, -5.588, 5.715, '8-32', '4-40'],
]) {
  parts[code] = {
    name: '6.4 mm translation stage',
    kind: 'stage',
    base,
    origin: [x0, -2.921, z0],
    sockets: [
      [0, 0],
      [-half, -half],
      [half, -half],
      [-half, half],
      [half, half],
      [smallL, 0],
      [smallR, 0],
    ].map(([x, z], i) =>
      tap(
        x - x0,
        15.24,
        z - z0,
        i < 5 ? base : small,
        ['Center', 'Rear L', 'Rear R', 'Front L', 'Front R', 'Left', 'Right'][i],
      ),
    ),
  };
}
for (const [size, aperture, diameter, center, depth] of [
  ['05', 12.7, 17.78, 16.002, 7.62],
  ['18', 18, 22.86, 19.05, 10.16],
  ['1', 25.4, 30.48, 22.098, 10.16],
  ['1.5', 38.1, 43.28, 28.575, 12.7],
  ['2', 50.8, 55.88, 34.417, 12.7],
]) {
  parts['LMR' + size + '/M'] = {
    name: 'Ø' + aperture + ' mm lens mount',
    kind: 'mount',
    base: 'M4',
    aperture,
    diameter,
    center,
    depth,
    sockets: [],
  };
}

parts.LMR1 = { ...parts['LMR1/M'], base: '8-32' };
for (const p of Object.values(parts))
  if (p.kind === 'post') p.sockets[0].thread = p === parts.TR2 ? '8-32' : 'M4';

export function fastener(socket, part) {
  if (socket.type === 'clamp') return part.kind === 'post' ? 'Thumbscrew' : null;
  if (socket.type === 'stud') return part.base === socket.thread ? 'Included ' + socket.label : null;
  if (socket.type !== part.base) return null;
  return threads[socket.type].label + ' setscrew';
}

export function joint(parent, socket, part) {
  const screw = fastener(socket, part);
  if (!screw) return null;
  const depth = socket.type === 'clamp' ? Math.min(parent.depth, part.length - 3) : 0;
  return { screw, depth };
}

export function place(nodes, definitions = parts) {
  const placed = [];
  const used = new Set();
  for (const [id, node] of nodes.entries()) {
    const part = definitions[node.code];
    if (!part) throw new Error('Load the local model for ' + node.code + '.');
    if (id === 0) {
      if (part.kind !== 'board') throw new Error('Start with the breadboard.');
      placed.push({ ...node, part, x: 0, y: 0, z: 0, angle: 0 });
      continue;
    }
    const parent = placed[node.parent],
      socket = parent?.part.sockets[node.port];
    const pair = socket && joint(parent.part, socket, part);
    if (!pair) throw new Error('The selected interfaces do not match.');
    const key = node.parent + ':' + node.port;
    if (used.has(key)) throw new Error('This hole is already occupied.');
    used.add(key);
    const { depth = pair.depth, angle = 0 } = node;
    if (!Number.isFinite(depth) || depth > pair.depth || depth < (pair.depth ? 10 : 0))
      throw new Error('Check the post insertion depth.');
    if (!Number.isFinite(angle)) throw new Error('Choose a rotation.');
    const c = Math.cos(parent.angle),
      s = Math.sin(parent.angle);
    const x = parent.x + socket.x * c + socket.z * s;
    const z = parent.z + socket.z * c - socket.x * s;
    const y = parent.y + socket.y - depth;
    const item = {
      ...node,
      part,
      x,
      y,
      z,
      depth,
      angle: parent.angle + (angle * Math.PI) / 180,
      screw: pair.screw,
      seat: socket,
    };
    for (const [i, other] of placed.entries()) {
      if (i === 0 || i === node.parent) continue;
      if (interferes(item, other))
        throw new Error('Too close to ' + other.code + '. Choose another hole or rotation.');
    }
    placed.push(item);
  }
  return placed;
}

// Footprints approximate the outer envelopes. A post can enter its own holder.
function envelope({ part: p }) {
  if (p.kind === 'post') return [6.34, 6.34, p.length, 0];
  if (p.kind === 'holder') return [12.5, 16.4, p.length, 3.9];
  if (p.kind === 'stage') return [15.95, 29.4, 15.24, 14.4];
  if (p.kind === 'mount') return [p.diameter / 2, p.depth / 2, p.center + p.diameter / 2, 0];
  return p.bounds;
}

function interferes(a, b) {
  const [aw, ad, ah, ao] = envelope(a),
    [bw, bd, bh, bo] = envelope(b);
  if (a.y + ah <= b.y + 0.02 || b.y + bh <= a.y + 0.02) return false;
  const dx = a.x + ao * Math.sin(a.angle) - b.x - bo * Math.sin(b.angle);
  const dz = a.z + ao * Math.cos(a.angle) - b.z - bo * Math.cos(b.angle);
  function radius(w, d, rotation) {
    return Math.abs(w * Math.cos(rotation)) + Math.abs(d * Math.sin(rotation));
  }
  return [a.angle, b.angle, a.angle + Math.PI / 2, b.angle + Math.PI / 2].every(
    (dir) =>
      Math.abs(dx * Math.cos(dir) - dz * Math.sin(dir)) <
      radius(aw, ad, a.angle - dir) + radius(bw, bd, b.angle - dir) - 0.02,
  );
}

export function detach(nodes, id) {
  const remap = new Map();
  const next = [];
  for (const [i, n] of nodes.entries()) {
    if (i && (id === i || !remap.has(n.parent))) continue;
    remap.set(i, next.length);
    next.push(i ? { ...n, parent: remap.get(n.parent) } : n);
  }
  return next;
}

export const starter = [
  { code: board },
  { code: 'PH30/M', parent: 0, port: 7 },
  { code: 'TR50/M', parent: 1, port: 0, depth: 18 },
  { code: 'LMR1/M', parent: 2, port: 0, angle: 0 },
  { code: 'TR30/M', parent: 0, port: 10 },
  { code: 'MS1/M', parent: 4, port: 0 },
];
