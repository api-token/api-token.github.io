import { parts, joint } from '../mechanics/joints.js';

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

export const mounts = Object.assign(Object.create(null), parts, {
  KM100: {
    kind: 'mount',
    name: 'Kinematic mirror mount',
    center: 25.4,
    faceOffset: 15.9893,
    diameter: 50.8,
    sockets: [],
    clearance: true,
    origin: [-25.31557, 13.46785, -1.08884],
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
for (const inches of [1, 1.5, 3, 4, 6, 8, 10, 12]) {
  const length = inches * 25.4;
  mounts['TR' + inches] = {
    ...parts.TR2,
    name: inches + '″ post',
    length,
    sockets: [{ ...parts.TR2.sockets[0], y: length }],
  };
}
for (const length of [25, 50, 75, 100]) {
  mounts['RS' + length + '/M'] = {
    kind: 'riser',
    name: length + ' mm mounting post',
    base: 'M6',
    length,
    sockets: [{ x: 0, y: length, z: 0, type: 'M6', label: 'M6 tap' }],
  };
}

export function kit(code) {
  return {
    codes: [code === 'LMR2/M' ? 'PH30/M' : 'PH40/M', code === 'LMR1' ? 'TR2' : 'TR30/M', code],
  };
}

// Clock the loose mount once. This is a starting adjustment, not a vendor tolerance.
export function looseMount(cad) {
  if (!Object.hasOwn(openings, cad.codes.at(-1))) return cad;
  const yaw = ((Math.random() < 0.5 ? -1 : 1) * (5 + Math.floor(Math.random() * 26))) / 10;
  return { ...cad, yaw };
}

export function connection(parent, code, tap, port = 0) {
  const part = mounts[code] ?? (tap && { base: tap.type });
  const socket = parent?.sockets[port];
  if (!part || !socket || parent.kind === 'board') return null;
  if (part.clearance)
    return parent.kind === 'post' ? { depth: 0, screw: 'Cap screw in place of stud' } : null;
  return joint(parent, socket, part);
}

export function stack(cad) {
  let parent;
  let y = 0,
    x = 0,
    z = 0,
    maxDepth = 0;
  const items = cad.codes.map((code, index) => {
    const part = mounts[code];
    if (index) {
      const port = cad.ports?.[index - 1] ?? 0;
      const pair = connection(parent, code, cad.tap, port);
      if (!pair) throw Error('Incompatible mounting points.');
      const seat = parent.sockets[port];
      x += seat.x;
      y += seat.y;
      z += seat.z;
      if (pair.depth) {
        maxDepth = pair.depth;
        const depth = cad.depth ?? maxDepth;
        if (!Number.isFinite(depth) || depth < 10 || depth > maxDepth)
          throw Error('Check insertion depth.');
        y -= depth;
      }
    }
    parent = part;
    return { code, part, x, y, z };
  });
  const top = items.at(-1);
  const opening = Object.hasOwn(openings, top.code) ? openings[top.code] : undefined;
  const center = opening ? y + top.part.center : null;
  return { items, top, center, opening, maxDepth };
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
  if (cad.tap) {
    const { index, type, side } = cad.tap;
    if (
      mounts[cad.codes.at(-1)] ||
      !Number.isInteger(index) ||
      index < 0 ||
      !['M4', '8-32', 'M6', '1/4-20', 'M3', '4-40'].includes(type) ||
      ![-1, 1].includes(side) ||
      cad.face !== undefined
    )
      return false;
  }
  if (cad.face !== undefined && mounts[cad.codes[0]] && mounts[cad.codes[0]].kind !== 'board')
    return false;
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

export function attach(base, child, port = 0) {
  const a = base.cad,
    b = child.cad;
  if (!a || !b || base.type !== 'hardware' || a.tap || b.face !== undefined) return null;
  const parent = mounts[a.codes.at(-1)];
  if (!connection(parent, b.codes[0], b.tap, port)) return null;
  const codes = [...a.codes, ...b.codes];
  const ports = (c) => c.ports ?? Array(c.codes.length - 1).fill(0);
  const cad = { ...a, ...b, codes, ports: [...ports(a), port, ...ports(b)] };
  if (!cad.ports.some(Boolean)) delete cad.ports;
  if (mounts[b.codes.at(-1)]?.kind === 'mount' && (child.angle || b.yaw !== undefined)) {
    cad.yaw = Number((((child.angle + (b.yaw ?? 0) - base.angle + 540) % 360) - 180).toFixed(6));
  }
  const next = { ...child, id: base.id, x: base.x, y: base.y, angle: base.angle, cad };
  return validMount(next) ? next : null;
}

export function detachTop(cad) {
  const next = { codes: cad.codes.slice(0, -1) };
  if (cad.ports) next.ports = cad.ports.slice(0, -1);
  if (cad.depth !== undefined && stack(next).maxDepth) next.depth = cad.depth;
  return next;
}

export function onBoard(cad) {
  const bottom = mounts[cad.codes[0]];
  return (
    bottom?.base === 'M6' ||
    bottom?.kind === 'base' ||
    (cad.codes.length === 1 && cad.tap?.type === 'M6')
  );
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
      const angle = p.angle + (p.cad.yaw ?? 0);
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
