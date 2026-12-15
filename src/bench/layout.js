import {
  attach,
  carriageAngle,
  seatPosition,
  kit,
  cellOptics,
  stack,
  validMount,
  pitch,
  deckBounds,
  boardPattern,
  tapAt,
  worldPoint,
  mounts,
  wrap,
} from './mounts.js';

export { pitch };
export const limits = deckBounds;
export const parts = {
  laser: { name: 'Laser', power: 1, axis: 0, width: 30, wavelength: 632.8 },
  lens: { name: 'Lens', focal: 250 },
  mirror: { name: 'Mirror', angle: 135, piston: 0, tip: 0, tilt: 0 },
  splitter: { name: 'Beam splitter', angle: -45, reflectance: 50 },
  phase: { name: 'Phase shifter', phase: 90 },
  polarizer: { name: 'Polarizer', axis: 45 },
  detector: { name: 'Detector', angle: 180 },
  pbs: { name: 'Polarizing splitter', angle: -45 },
  quarter: { name: 'Quarter-wave plate', axis: 45 },
  half: { name: 'Half-wave plate', axis: 45 },
  iris: { name: 'Iris', opening: 20 },
  stop: { name: 'Beam stop' },
};

export const controls = {
  angle: ['Normal', '°', -180, 180, 1],
  phase: ['Phase delay', '°', 0, 360, 1],
  tip: ['Tip (pitch)', '°', -3, 3, 0.01],
  tilt: ['Tilt (yaw)', '°', -3, 3, 0.01],
  piston: ['Mirror travel', 'nm', -1000, 1000, 0.1],
  wavelength: ['Wavelength', 'nm', 400, 700, 0.1],
  power: ['Power', 'mW', 0, 10, 0.1],
  width: ['Beam width', 'mm', 1, 60, 1],
  axis: ['Axis', '°', 0, 180, 0.5],
  focal: ['Focal length', 'mm', 100, 1000, 5],
  reflectance: ['Reflection', '%', 0, 100, 1],
  opening: ['Opening', 'mm', 0, 60, 1],
};

export function makePart(id, type, x, y, overrides = {}) {
  const { name, ...defaults } = parts[type] ?? {};
  return { id, type, x, y, angle: 0, ...defaults, ...overrides };
}

// Catalog hardware is plain unless the part is itself the optic, like a laser module.
export function catalogPart(id, cad) {
  const type = mounts[cad.codes.at(-1)]?.head ?? 'hardware';
  const p = makePart(id, type, 0, 0, { cad });
  if (type === 'laser') p.width = Math.min(p.width, Math.floor(stack(cad).opening));
  return p;
}

export const examples = {
  'Mach–Zehnder': [
    ['laser', -450, -125, { width: 16 }],
    ['splitter', -250, -125],
    ['mirror', -250, 75, { angle: -45 }],
    ['phase', 0, 75],
    ['mirror', 200, -125],
    ['splitter', 200, 75],
    ['detector', 425, 75],
    ['detector', 200, 200, { angle: -90 }],
  ],
  Michelson: [
    ['laser', -425, 0, { width: 16 }],
    ['splitter', -75, 0],
    ['mirror', 100, 0, { angle: 180 }],
    ['mirror', -75, 175, { angle: -90 }],
    ['detector', -75, -175, { angle: 90 }],
  ],
  'Split & focus': [
    ['laser', -450, -100],
    ['splitter', -150, -100],
    ['mirror', -150, 150, { angle: -45 }],
    ['polarizer', 100, 150],
    ['lens', 150, -100],
    ['detector', 400, -100],
    ['detector', 400, 150],
  ],
  'Thin lens': [
    ['laser', -425, 0, { width: 50 }],
    // The DET36A2 sensor is 10.7 mm ahead of its post, at the focus.
    ['lens', -25, 0, { focal: 339.3 }],
    ['detector', 325, 0],
  ],
  'Crossed polarizers': [
    ['laser', -425, 0],
    ['polarizer', -175, 0, { axis: 0 }],
    ['polarizer', 125, 0, { axis: 90 }],
    ['detector', 425, 0],
  ],
  'Quarter-wave plate': [
    ['laser', -425, 0],
    ['quarter', -200, 0],
    ['pbs', 25, 0],
    ['detector', 25, 175, { angle: -90 }],
    ['detector', 400, 0],
  ],
  'Double pass': [
    ['laser', -425, 0],
    ['pbs', -175, 0],
    ['quarter', 50, 0],
    ['mirror', 325, 0, { angle: 180 }],
    ['detector', -175, -175, { angle: 90 }],
  ],
};

// A 0.012° mirror tilt gives about 1.51 mm between fringes at 632.8 nm.
examples['Interference fringes'] = examples['Mach–Zehnder'].map((args, index) =>
  index === 2 ? ['mirror', -250, 75, { angle: -44.988 }] : args,
);

export function example(name) {
  return examples[name].map((args, i) => makePart(i + 1, ...args));
}

// Each optic's catalog parts on the 65.098 mm row, above its holder and post.
const stock = {
  // An AD11F or SM1T2 in the LMR1/M thread holds the module or iris on the lens axis.
  laser: { codes: ['PH40/M', 'TR30/M', 'LMR1/M', 'AD11F', 'CPS635R'] },
  iris: { codes: ['PH40/M', 'TR30/M', 'LMR1/M', 'SM1T2', 'SM1D25'] },
  // 40 mm holder + 30 mm post + 19.05 mm cube center − 23.952 mm insertion = 65.098 mm.
  splitter: { codes: ['PH40/M', 'TR30/M', 'BSH1/M', 'BS013'], depth: 23.952 },
  pbs: { codes: ['PH40/M', 'TR30/M', 'BSH1/M', 'PBS251'], depth: 23.952 },
  // 30 mm holder + 30 mm post + 25 mm axis − 19.902 mm insertion = 65.098 mm.
  detector: { codes: ['PH30/M', 'TR30/M', 'DET36A2'], depth: 19.902 },
  stop: { codes: ['PH30/M', 'TR30/M', 'BT610/M'], depth: 19.902 },
  // 30 mm holder + 30 mm post + 10.922 mm adapter + 15.5 mm axis − 21.324 mm insertion = 65.098 mm.
  phase: { codes: ['PH30/M', 'TR30/M', 'AS4M25E', 'EO-PM-NR-C1'], depth: 21.324 },
};

// Attach each code above the post in turn. The last is the optic itself.
function build(p, { codes, ...post }) {
  let held = { ...p, type: 'hardware', cad: { codes: codes.slice(0, 2), ...post } };
  for (const code of codes.slice(2, -1)) held = attach(held, catalogPart(0, { codes: [code] }));
  return attach(held, { ...p, cad: { codes: codes.slice(-1) } });
}

export function mountedOptic(p, centered = false) {
  // A KM100 projects the reflecting face 15.9893 mm in front of the post.
  // Use a shorter holder to match the source height. Start facing the source
  // so a beam on the same row strikes the center of the mirror.
  if (p.type === 'mirror' && !centered) {
    // 30 mm holder + 30 mm post + 25.4 mm mount − 20.302 mm insertion = 65.098 mm.
    const cad = { codes: ['PH30/M', 'TR30/M', 'KM100'], depth: 20.302 };
    return { ...p, angle: 180, cad };
  }
  // A clamped module or cube, or a threaded iris, turns with its mount.
  if (p.type === 'laser') return build({ ...p, width: 10 }, stock.laser);
  if (['iris', 'splitter', 'pbs'].includes(p.type)) return build(p, stock[p.type]);
  const cad = structuredClone(
    stock[p.type] ?? kit(cellOptics.includes(p.type) ? 'LMR1/M' : 'head:' + p.type),
  );
  // Keep the base on whole degrees and expose fine alignment in Mount rotation.
  const angle = Math.round(p.angle);
  if (angle !== p.angle) cad.yaw = Number((p.angle - angle).toFixed(6));
  return { ...p, angle, cad };
}

export function mountedExample(name) {
  // Example mirrors turn beams at the grid intersections.
  return example(name).map((p) => mountedOptic(p, true));
}

// Boards saved before the catalog parts drew each optic as a head on its
// post, at the LMR1/M axis height. The parts that now sit above the stock
// post take the head's place. The first mount takes its clocking, as its own
// yaw when it holds the optic, or as a joint turn when the optic clamps into it.
function replaceHead(p) {
  const { cad } = p;
  const last = Array.isArray(cad?.codes) ? cad.codes.length - 1 : 0;
  if (last < 1 || cad.codes[last] !== 'head:' + p.type || !Object.hasOwn(stock, p.type)) return p;
  try {
    const below = { codes: cad.codes.slice(0, -1) };
    for (const key of ['parents', 'ports', 'turns', 'inlets', 'depths', 'taps', 'travel'])
      if (Array.isArray(cad[key])) below[key] = cad[key].slice(0, -1);
    if (below.travel && !below.travel.some(Boolean)) delete below.travel;
    if (cad.depth !== undefined) below.depth = cad.depth;
    const parentIndex = cad.parents?.[last - 1] ?? last - 1;
    const port = cad.ports?.[last - 1] ?? 0;
    const parent = stack(below).items[parentIndex];
    const socket = parent.part.sockets[port];
    const height = seatPosition(parent, { ...socket, y: socket.y + mounts['LMR1/M'].center }).y;
    const yaw = wrap((cad.turns?.[last - 1] ?? 0) + (cad.yaw ?? 0));
    const [holder, , ...codes] = stock[p.type].codes;
    const clocked = codes.find((code) => mounts[code].kind === 'mount');
    let held = { ...p, type: 'hardware', cad: below };
    for (const [i, code] of codes.entries()) {
      const part = { ...catalogPart(0, { codes: [code] }), angle: 0 };
      if (code === clocked && yaw)
        Object.assign(
          part,
          stack({ codes: [code] }).opening
            ? { angle: p.angle + carriageAngle(parent), cad: { codes: [code], yaw } }
            : { angle: yaw },
        );
      held = i ? attach(held, part) : attach(held, part, port, parentIndex);
    }
    const next = { ...p, cad: lift(held.cad, height, holder) };
    if (p.type === 'laser') next.width = Math.min(p.width, held.width);
    return next;
  } catch {
    return p;
  }
}

// Boards saved before the cubes were separate parts clocked the platform by
// its own yaw and put the cube center 20.955 mm above its post face. The
// platform's joint takes the yaw. A splitter gets its cube back, with the
// post raised to the same beam height.
function seatCube(p) {
  const codes = p.cad?.codes;
  if (!Array.isArray(codes) || !mounts[codes.at(-1)]?.sockets.some((s) => s.type === 'cubeSeat'))
    return p;
  try {
    if (p.type !== 'hardware') {
      const height = seatPosition(stack(p.cad).items.at(-1), { y: 20.955 }).y;
      const cube = { ...p, cad: { codes: stock[p.type].codes.slice(-1) } };
      const held = attach({ ...p, type: 'hardware' }, cube);
      return { ...held, cad: lift(held.cad, height) };
    }
    const { yaw, ...cad } = p.cad;
    if (!yaw) return p;
    const last = codes.length - 1;
    if (!last) return { ...p, angle: wrap(p.angle + yaw), cad };
    const turns = cad.turns?.slice() ?? Array(last).fill(0);
    turns[last - 1] = wrap(turns[last - 1] + yaw);
    return { ...p, cad: { ...cad, turns } };
  } catch {
    return p;
  }
}

// Set the optic at `height` with the nearest post insertion, within the
// post's travel. A post that cannot sink far enough moves to `holder`.
function lift(cad, height, holder) {
  const { items, center } = stack(cad);
  if (Math.abs(center - height) < 1e-9) return cad;
  for (let item = items.at(-1); item.index; item = items[item.parentIndex]) {
    const { insertion, pair } = item;
    if (!insertion || pair.slide) continue;
    const { minimum, maximum } = insertion;
    const depth = insertion.depth + center - height;
    const { depth: _, ...rest } = cad;
    const depths = (d) =>
      items.slice(1).map((i) => (i === item ? d : (i.insertion?.depth ?? null)));
    const parent = items[item.parentIndex];
    if (depth > maximum && parent.part.kind === 'holder' && parent.code !== holder) {
      const codes = cad.codes.map((code, i) => (i === parent.index ? holder : code));
      return lift({ ...rest, codes, depths: depths(minimum) }, height, holder);
    }
    return { ...rest, depths: depths(Math.min(maximum, Math.max(minimum, depth))) };
  }
  return cad;
}

export function restoreBoard(saved) {
  if (!Array.isArray(saved)) return [];
  const migrated = saved.map((p) => {
    if (!p || !Number.isInteger(p.x) || !Number.isInteger(p.y) || (p.type === 'hardware' && !p.cad))
      return null;
    p = seatCube(replaceHead(p));
    const cad = p.cad ?? kit(p.type === 'mirror' ? 'KM100' : 'LMR1/M');
    const next = {
      ...(p.type === 'mirror' && { tip: 0, tilt: 0 }),
      ...p,
      cad,
      x: Math.round(p.x / pitch) * pitch,
      y: Math.round(p.y / pitch) * pitch,
    };
    if (!p.cad) {
      const diameter = Math.floor(stack(cad).opening);
      if (p.type === 'laser' && Number.isFinite(p.width)) next.width = Math.min(p.width, diameter);
      if (p.type === 'iris' && Number.isFinite(p.opening))
        next.opening = Math.min(p.opening, diameter);
    }
    return next;
  });
  if (validLayout(migrated)) return migrated;
  // A stage, offset holder or board can predate its multi-hole footprint.
  const grown = (p) => {
    const base = mounts[p?.cad?.codes?.[0]];
    return !!(
      base?.pattern ||
      base?.rim ||
      base?.slot ||
      base?.captive ||
      base?.kind === 'breadboard'
    );
  };
  const loose = migrated.map((p) =>
    p?.type === 'hardware' &&
    grown(p) &&
    p.cad.codes.length === 1 &&
    Object.keys(p.cad).length === 1
      ? { ...p, cad: { codes: p.cad.codes, face: 0 } }
      : p,
  );
  if (!validParts(loose)) return [];
  const out = loose.map((p) => (grown(p) ? null : p));
  const placed = () => out.filter(Boolean);
  if (!placed().every((p) => fits(placed(), p))) return [];
  // Keep a single part loose if its footprint would conflict. Drop only an
  // assembly that cannot fit at all.
  for (const [i, p] of loose.entries()) if (!out[i] && fits(placed(), p)) out[i] = p;
  // Restore each valid footprint without disturbing the rest of the bench.
  for (const [i, p] of migrated.entries()) {
    if (out[i] && p !== out[i] && fits(placed(), p)) out[i] = p;
  }
  return placed();
}

export function boardHoles(p) {
  const offsets = p.cad && boardPattern(p.cad);
  if (!offsets) return [p];
  const { x, z } = stack(p.cad).items[0];
  return offsets.map(([dx, dz]) => {
    const point = worldPoint(p, x + dx, z + dz);
    return { x: Math.round(point.x), y: Math.round(point.y) };
  });
}

function footprint(p) {
  const holder = mounts[p.cad.codes[0]];
  if (
    ['breadboard', 'rail'].includes(holder?.kind) &&
    p.cad.face === undefined &&
    !tapAt(p.cad, 0)
  ) {
    const { x, z } = stack(p.cad).items[0];
    const dx = (holder.width - pitch) / 2,
      dz = (holder.length - pitch) / 2;
    const along = holder.kind === 'rail' ? [dz, 0] : [dx, dz];
    return [-1, 1].flatMap((i) =>
      [-1, 1].map((j) => worldPoint(p, x + i * along[0], z + j * along[1])),
    );
  }
  if (holder?.rim && p.cad.face === undefined && !tapAt(p.cad, 0)) {
    const margin = holder.footRadius - pitch / 2;
    return [
      { x: p.x - margin, y: p.y - margin },
      { x: p.x + margin, y: p.y + margin },
    ];
  }
  if ((holder?.slot || holder?.captive) && p.cad.face === undefined && !tapAt(p.cad, 0)) {
    const post = holder.sockets[0];
    if (!post) return [p];
    return [p, worldPoint(p, post.x, post.z)];
  }
  return boardHoles(p);
}

export function fits(layout, p) {
  if (!p.cad)
    return (
      Math.abs(p.x) <= 500 &&
      Math.abs(p.y) <= 200 &&
      layout.every((q) => q.id === p.id || Math.hypot(q.x - p.x, q.y - p.y) >= 75)
    );
  if (p.x % pitch !== 0 || p.y % pitch !== 0 || (boardPattern(p.cad) && p.angle % 90 !== 0))
    return false;
  const holes = footprint(p);
  const anchors = boardPattern(p.cad) ? boardHoles(p) : holes;
  if (
    anchors.some(
      ({ x, y }) =>
        x < pitch - limits.x - 1e-6 ||
        x > limits.x + 1e-6 ||
        y < pitch - limits.y - 1e-6 ||
        y > limits.y + 1e-6,
    )
  )
    return false;
  // Reserve every bolt and the area between them. A post under a solid
  // platform would intersect it even if the center tap were still free.
  const occupied = (a) => {
    const xs = a.map((h) => h.x),
      ys = a.map((h) => h.y);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  };
  const [left, right, bottom, top] = occupied(holes);
  return layout.every((q) => {
    if (q.id === p.id) return true;
    if (!q.cad) return Math.hypot(q.x - p.x, q.y - p.y) >= 75;
    const [l, r, b, t] = occupied(footprint(q));
    const gap = pitch - 1e-6;
    return l - right >= gap || left - r >= gap || b - top >= gap || bottom - t >= gap;
  });
}

export function nearbyCopy(layout, snapshot, id) {
  const copy = { ...structuredClone(snapshot), id };
  if (!validMount(copy)) return null;
  const holes = [];
  for (let x = pitch - limits.x; x <= limits.x; x += pitch) {
    for (let y = pitch - limits.y; y <= limits.y; y += pitch) {
      holes.push({ x, y, distance: (x - copy.x) ** 2 + (y - copy.y) ** 2 });
    }
  }
  holes.sort((a, b) => a.distance - b.distance);
  for (const { x, y } of holes) {
    const candidate = { ...copy, x, y };
    if (fits(layout, candidate)) return candidate;
  }
  return null;
}

function validParts(layout) {
  if (!Array.isArray(layout) || layout.length > 48) return false;
  const ids = new Set();
  return layout.every((p) => {
    if (
      !p ||
      typeof p.type !== 'string' ||
      (p.type !== 'hardware' && !Object.hasOwn(parts, p.type)) ||
      !validMount(p) ||
      !Number.isSafeInteger(p.id) ||
      p.id < 1 ||
      ids.has(p.id)
    )
      return false;
    ids.add(p.id);
    const fields = Object.keys(makePart(p.id, p.type, 0, 0));
    return (
      fields.length + (p.cad ? 1 : 0) === Object.keys(p).length &&
      Number.isInteger(p.x) &&
      Number.isInteger(p.y) &&
      fields.every((k) => {
        if (!controls[k]) return true;
        const value = k === 'focal' ? Math.abs(p[k]) : p[k];
        return Number.isFinite(p[k]) && value >= controls[k][2] && value <= controls[k][3];
      })
    );
  });
}

export function validLayout(layout) {
  return validParts(layout) && layout.every((p) => fits(layout, p));
}
