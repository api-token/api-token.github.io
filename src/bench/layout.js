import { kit, validMount } from './mounts.js';

export const pitch = 25;
export const limits = { x: 500, y: 200 };
export const parts = {
  laser: { name: 'Laser', power: 1, axis: 0, width: 30, wavelength: 632.8 },
  lens: { name: 'Lens', focal: 250 },
  mirror: { name: 'Mirror', angle: 135, piston: 0 },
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
    ['lens', -25, 0, { focal: 350 }],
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

export function example(name) {
  return examples[name].map((args, i) => makePart(i + 1, ...args));
}

export function mountedInterferometer() {
  const layout = example('Mach–Zehnder');
  for (const p of layout) {
    if (p.type === 'mirror') p.cad = kit('KM100');
    if (p.type === 'phase' || p.type === 'splitter') p.cad = kit('LMR1/M');
    if (p.type === 'laser') p.width = 10;
  }
  return layout;
}

export function fits(layout, { x, y, id }) {
  return (
    Math.abs(x) <= limits.x &&
    Math.abs(y) <= limits.y &&
    layout.every((p) => p.id === id || Math.hypot(p.x - x, p.y - y) >= 75)
  );
}

export function validLayout(layout) {
  if (!Array.isArray(layout) || layout.length > 48) return false;
  const ids = new Set();
  return (
    layout.every((p) => {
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
    }) && layout.every((p) => fits(layout, p))
  );
}
