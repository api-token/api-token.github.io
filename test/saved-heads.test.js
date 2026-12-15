import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examples, mountedExample, restoreBoard, validLayout } from '../src/bench/layout.js';
import { deckBounds, mounts, opticalLayout } from '../src/bench/mounts.js';
import { trace } from '../src/physics.js';
import { simulateWaves } from '../src/waves.js';

const near = (actual, expected, tolerance = 1e-9, label = '') =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${label} ${actual} ≠ ${expected}`);

// Boards saved before the catalog parts, with what that build traced for
// them: the optic heights and angles, then the detector readings.
const head = (type, extra) => ({ codes: ['PH40/M', 'TR30/M', 'head:' + type], ...extra });
const laser = { type: 'laser', power: 1, axis: 0, width: 10, wavelength: 632.8 };
const detectors = (y, extra) => [
  { id: 3, type: 'detector', x: 100, y, angle: 180, cad: head('detector', extra) },
  { id: 4, type: 'detector', x: -100, y: y + 150, angle: -90, cad: head('detector', extra) },
];
const source = ['PH40/M', 'TR30/M', 'LMR1/M', 'AD11F', 'CPS635R'];
const platform = ['PH40/M', 'TR30/M', 'BSH1/M'];
const cube = (code) => [...platform, code];
// A post that bottoms out in the PH40/M moves to the shorter PH30/M.
const sensor = ['PH30/M', 'TR30/M', 'DET36A2'];
const saved = {
  'yawed laser and splitter': {
    layout: [
      { id: 1, ...laser, x: -300, y: -100, angle: 0, cad: head('laser', { yaw: 0.4 }) },
      { id: 2, type: 'splitter', x: -100, y: -100, angle: -45, reflectance: 50, cad: head('splitter', { yaw: 0.3 }) },
      ...detectors(-100),
    ],
    codes: [source, cube('BS013'), sensor, sensor],
    heights: [65.098, 65.098, 65.098, 65.098],
    angles: [0.4, -44.7, 180, -90],
    rays: { 3: 0.5, 4: 0.5 },
    waves: { 3: 0.4999998253, 4: 0.4999998498 },
  },
  'raised posts and a polarizing splitter': {
    layout: [
      { id: 1, ...laser, axis: 45, x: -300, y: 0, angle: 0, cad: head('laser', { depth: 20 }) },
      { id: 2, type: 'pbs', x: -100, y: 0, angle: -45, cad: head('pbs', { depth: 20 }) },
      ...detectors(0, { depth: 20 }),
    ],
    codes: [source, cube('PBS251'), ['PH40/M', 'TR30/M', 'DET36A2'], ['PH40/M', 'TR30/M', 'DET36A2']],
    heights: [72.098, 72.098, 72.098, 72.098],
    angles: [0, -45, 180, -90],
    rays: { 3: 0.5, 4: 0.5 },
    waves: { 3: 0.4999999103, 4: 0.4999999215 },
  },
  'laser on a moved stage': {
    layout: [
      {
        id: 1,
        ...laser,
        x: -300,
        y: 100,
        angle: 90,
        cad: {
          codes: ['DTS25/M', 'RP01/M', 'PH40/M', 'TR30/M', 'head:laser'],
          travel: [{ z: 2 }, { yaw: 30 }, null, null, null],
          yaw: -1.5,
        },
      },
    ],
    codes: [['DTS25/M', 'RP01/M', ...source]],
    heights: [101.227],
    angles: [118.5],
    faces: [{ x: -298, y: 100 }],
  },
  'iris, phase shifter, detector and stop': {
    layout: [
      { id: 1, ...laser, x: -300, y: -100, angle: 0, cad: head('laser') },
      { id: 2, type: 'iris', x: -200, y: -100, angle: 0, opening: 8, cad: head('iris') },
      { id: 3, type: 'splitter', x: -100, y: -100, angle: -45, reflectance: 50, cad: head('splitter') },
      { id: 4, type: 'phase', x: 0, y: -100, angle: 0, phase: 45, cad: head('phase', { yaw: 0.25 }) },
      { id: 5, type: 'detector', x: 200, y: -100, angle: 180, cad: head('detector') },
      { id: 6, type: 'stop', x: -100, y: 100, angle: -90, cad: head('stop', { yaw: 0.5 }) },
    ],
    codes: [
      source,
      ['PH40/M', 'TR30/M', 'LMR1/M', 'SM1T2', 'SM1D25'],
      cube('BS013'),
      ['PH30/M', 'TR30/M', 'AS4M25E', 'EO-PM-NR-C1'],
      sensor,
      ['PH30/M', 'TR30/M', 'BT610/M'],
    ],
    heights: [65.098, 65.098, 65.098, 65.098, 65.098, 65.098],
    angles: [0, 0, -45, 0.25, 180, -89.5],
    rays: { 5: 0.39990234375 },
    waves: { 5: 0.3234811312 },
    absorbed: 0.60009765625,
  },
  'raised iris, phase shifter and stop': {
    layout: [
      { id: 1, ...laser, x: -300, y: 0, angle: 0, cad: head('laser', { depth: 20 }) },
      { id: 2, type: 'iris', x: -200, y: 0, angle: 0, opening: 20, cad: head('iris', { depth: 20 }) },
      { id: 3, type: 'phase', x: -100, y: 0, angle: 0, phase: 90, cad: head('phase', { depth: 20 }) },
      { id: 4, type: 'stop', x: 200, y: 0, angle: 180, cad: head('stop', { depth: 20 }) },
    ],
    codes: [
      source,
      ['PH40/M', 'TR30/M', 'LMR1/M', 'SM1T2', 'SM1D25'],
      ['PH40/M', 'TR30/M', 'AS4M25E', 'EO-PM-NR-C1'],
      ['PH40/M', 'TR30/M', 'BT610/M'],
    ],
    heights: [72.098, 72.098, 72.098, 72.098],
    angles: [0, 0, 0, 180],
    absorbed: 1,
  },
  // Before the cubes were parts, the platform was the splitter, clocked by its
  // own yaw with the cube center 20.955 mm above it. An empty one stays hardware.
  'platform splitter and an empty platform': {
    layout: [
      { id: 1, ...laser, x: -300, y: -100, angle: 0, cad: { codes: source, ports: [0, 0, 0, 1] } },
      {
        id: 2,
        type: 'splitter',
        x: -100,
        y: -100,
        angle: -45,
        reflectance: 50,
        cad: { codes: ['PH40/M', 'TR30/M', 'BSH1/M'], depth: 25.857, yaw: 0.3 },
      },
      { id: 3, type: 'detector', x: 100, y: -100, angle: 180, cad: { codes: sensor, depth: 19.902 } },
      { id: 4, type: 'detector', x: -100, y: 50, angle: -90, cad: { codes: sensor, depth: 19.902 } },
      { id: 5, type: 'hardware', x: 200, y: 100, angle: 0, cad: { codes: platform, yaw: 1.5 } },
    ],
    codes: [source, cube('BS013'), sensor, sensor, platform],
    heights: [65.098, 65.098, 65.098, 65.098],
    angles: [0, -44.7, 180, -90],
    rays: { 3: 0.5, 4: 0.5 },
    waves: { 3: 0.4999999366, 4: 0.4999999458 },
    turns: { 5: [0, 1.5] },
  },
  'polarizing platform on a turned stage': {
    layout: [
      {
        id: 1,
        type: 'pbs',
        x: -100,
        y: 0,
        angle: 0,
        cad: {
          codes: ['DTS25/M', 'RP01/M', 'PH40/M', 'TR2', 'BSH1'],
          travel: [{ z: 2 }, { yaw: 30 }, null, null, null],
          depths: [null, null, 30, null],
          turns: [0, 0, 0, 90],
          yaw: 0.5,
        },
      },
    ],
    codes: [['DTS25/M', 'RP01/M', 'PH40/M', 'TR2', 'BSH1', 'PBS251']],
    heights: [117.884],
    angles: [120.5],
    faces: [{ x: -100, y: -2 }],
  },
};

// Each face moves forward along its normal by its distance ahead of the post:
// the laser window past the AD11F, the iris leaves past the SM1T2, the
// DET36A2 sensor and the BT610/M entrance plate.
const ahead = { laser: 14.986, iris: 21.996, detector: 10.7, stop: 38 };

test('saved heads reopen as catalog parts on the same beam', () => {
  for (const [name, old] of Object.entries(saved)) {
    const layout = restoreBoard(structuredClone(old.layout));
    assert.equal(layout.length, old.layout.length, name);
    assert.ok(validLayout(layout), name);
    assert.deepEqual(restoreBoard(JSON.parse(JSON.stringify(layout))), layout, name);
    for (const [i, p] of layout.entries()) {
      const { cad, ...controls } = old.layout[i];
      assert.deepEqual({ ...p, cad: undefined }, { ...controls, cad: undefined }, name);
      assert.deepEqual(p.cad.codes, old.codes[i], name);
      const below = cad.codes.length - 1;
      if (cad.travel) assert.deepEqual(p.cad.travel.slice(0, below), cad.travel.slice(0, -1));
      if (old.turns?.[p.id]) assert.deepEqual(p.cad.turns, old.turns[p.id], name);
    }
    const optics = opticalLayout(layout);
    for (const [i, p] of optics.entries()) {
      near(p.height, old.heights[i], 1e-9, name + ' height');
      near(p.angle, old.angles[i], 1e-9, name + ' angle');
      const start = old.faces?.[i] ?? old.layout[i];
      const a = (p.angle * Math.PI) / 180;
      const [dx, dy] = [p.x - start.x, p.y - start.y];
      near(dy * Math.cos(a) - dx * Math.sin(a), 0, 1e-9, name + ' beam line');
      near(dx * Math.cos(a) + dy * Math.sin(a), ahead[p.type] ?? 0, 1e-9, name + ' face');
    }
    const rays = trace(optics, deckBounds);
    const waves = simulateWaves(optics, deckBounds, 256);
    // Moving a sensor or iris along the beam shifts the diffraction by a few 1e-6.
    for (const [id, power] of Object.entries(old.rays ?? {}))
      near(rays.readings.get(+id).detected, power, 1e-9, name + ' rays');
    for (const [id, power] of Object.entries(old.waves ?? {}))
      near(waves.images.get(+id).power, power, 1e-5, name + ' waves');
    if (old.absorbed !== undefined) near(rays.absorbed, old.absorbed, 1e-9, name + ' absorbed');
  }
  for (const type of ['laser', 'splitter', 'pbs', 'detector', 'iris', 'stop', 'phase'])
    assert.equal(mounts['head:' + type], undefined, type);

});

// Detector readings of each mounted example before the catalog parts.
const readings = [
  ['Mach–Zehnder', [0.5, 0.5], [0.4999988, 0.4999986]],
  ['Michelson', [1], [0.9999985]],
  ['Split & focus', [0.5, 0.25], [0.4999998, 0.2499997]],
  ['Thin lens', [1], [0.9999998]],
  ['Crossed polarizers', [0], [0]],
  ['Quarter-wave plate', [0.5, 0.5], [0.4999997, 0.4999996]],
  ['Double pass', [1], [0.9999604]],
  ['Interference fringes', [0.5, 0.5], [0.4999505, 0.5000069]],
];

test('each mounted example reads the same detector power as before', () => {
  assert.deepEqual(
    readings.map(([name]) => name),
    Object.keys(examples),
  );
  for (const [name, rays, waves] of readings) {
    const optics = opticalLayout(restoreBoard(mountedExample(name)));
    for (const p of optics) near(p.height, 65.098, 1e-9, name);
    const ids = optics.filter((p) => p.type === 'detector').map((p) => p.id);
    const traced = trace(optics, deckBounds);
    const fields = simulateWaves(optics, deckBounds, 256);
    for (const [i, id] of ids.entries()) {
      near(traced.readings.get(id).detected, rays[i], 1e-8, name + ' rays');
      near(fields.images.get(id).power, waves[i], 1e-4, name + ' waves');
    }
  }
});
