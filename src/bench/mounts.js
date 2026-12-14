import { parts, joint } from '../mechanics/joints.js';

export const beamHeight = 76;
export const faces = ['−Y', '+Y', '−X', '+X', '−Z', '+Z'];
export const inserts = [
  'lens',
  'mirror',
  'phase',
  'polarizer',
  'quarter',
  'half',
  'splitter',
  'pbs',
];

// The narrowest through bore (including the retaining ring) in each STEP model.
const openings = {
  'LMR05/M': 11.049,
  'LMR18/M': 15.748,
  'LMR1/M': 22.9108,
  LMR1: 22.9108,
  'LMR1.5/M': 34.925,
  'LMR2/M': 48.26,
  KM100: 23.876,
};

export const mounts = Object.assign(Object.create(null), parts, {
  KM100: {
    kind: 'mount',
    name: 'Kinematic mirror mount',
    center: 25.4,
    faceOffset: 15.9893,
    diameter: 50.8,
    sockets: [],
    origin: [-25.31557, 13.46785, -1.08884],
  },
});

export function kit(code) {
  const post = 'TR30/M';
  const holder = code === 'LMR2/M' ? 'PH30/M' : 'PH40/M';
  const depth = mounts[holder].length + mounts[post].length + mounts[code].center - beamHeight;
  return { codes: [holder, post, code], depth: Number(depth.toFixed(3)) };
}

export function connection(parent, code, tap) {
  const part = mounts[code] ?? (tap && { base: tap.type });
  const socket = parent?.sockets[0];
  if (!part || !socket || parent.kind === 'board') return null;
  // The KM100 has a clearance hole. Its cap screw replaces the post's removable stud.
  if (code === 'KM100') return parent.kind === 'post' ? { depth: 0 } : null;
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
      const pair = connection(parent, code, cad.tap);
      if (!pair) throw Error('Incompatible mounting points.');
      const seat = parent.sockets[0];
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
    cad.face !== undefined &&
    (!faces[cad.face] || !Number.isInteger(cad.face) || cad.codes.length !== 1)
  )
    return false;
  if (cad.tap) {
    const { index, type, side } = cad.tap;
    if (
      cad.codes.length !== 3 ||
      mounts[cad.codes[2]] ||
      !Number.isInteger(index) ||
      index < 0 ||
      !['M4', '8-32'].includes(type) ||
      ![-1, 1].includes(side) ||
      cad.codes[0] !== 'PH40/M' ||
      cad.codes[1] !== (type === 'M4' ? 'TR30/M' : 'TR2')
    )
      return false;
  }
  if (cad.face !== undefined && mounts[cad.codes[0]] && mounts[cad.codes[0]].kind !== 'board')
    return false;
  try {
    const { top, opening, maxDepth } = stack(cad);
    if (cad.depth !== undefined && !maxDepth) return false;
    if (p.type === 'hardware') return true;
    return (
      cad.codes.length > 1 &&
      !!opening &&
      inserts.includes(p.type) &&
      (top.code !== 'KM100' || p.type === 'mirror')
    );
  } catch {
    return false;
  }
}

export function opticalLayout(layout) {
  return layout
    .filter((p) => p.type !== 'hardware')
    .map((p) => {
      if (!p.cad) return p;
      const { center, opening, top } = stack(p.cad);
      const offset = center - beamHeight;
      const chord = (diameter) => 2 * Math.sqrt(Math.max(0, (diameter / 2) ** 2 - offset ** 2));
      return { ...p, clearDiameter: chord(opening), outerDiameter: chord(top.part.diameter) };
    });
}
