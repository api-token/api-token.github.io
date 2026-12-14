import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examples, mountedExample, restoreBoard, validLayout } from '../src/bench/layout.js';
import { deckBounds, mounts, opticalLayout } from '../src/bench/mounts.js';
import { trace } from '../src/physics.js';
import { simulateWaves } from '../src/waves.js';

const near = (actual, expected, tolerance = 1e-9, label = '') =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${label} ${actual} ≠ ${expected}`);

// Boards saved before the catalog laser and splitters, with what that build
// traced for them: the optic heights and angles, then the detector readings.
const laser = { type: 'laser', power: 1, axis: 0, width: 10, wavelength: 632.8 };
const detectors = (y, extra) => [
  { id: 3, type: 'detector', x: 100, y, angle: 180, cad: { codes: ['PH40/M', 'TR30/M', 'head:detector'], ...extra } },
  { id: 4, type: 'detector', x: -100, y: y + 150, angle: -90, cad: { codes: ['PH40/M', 'TR30/M', 'head:detector'], ...extra } },
];
const saved = {
  'yawed laser and splitter': {
    layout: [
      { id: 1, ...laser, x: -300, y: -100, angle: 0, cad: { codes: ['PH40/M', 'TR30/M', 'head:laser'], yaw: 0.4 } },
      { id: 2, type: 'splitter', x: -100, y: -100, angle: -45, reflectance: 50, cad: { codes: ['PH40/M', 'TR30/M', 'head:splitter'], yaw: 0.3 } },
      ...detectors(-100),
    ],
    heights: [65.098, 65.098, 65.098, 65.098],
    angles: [0.4, -44.7, 180, -90],
    rays: [0.5, 0.5],
    waves: [0.4999998253, 0.4999998498],
  },
  'raised posts and a polarizing splitter': {
    layout: [
      { id: 1, ...laser, axis: 45, x: -300, y: 0, angle: 0, cad: { codes: ['PH40/M', 'TR30/M', 'head:laser'], depth: 20 } },
      { id: 2, type: 'pbs', x: -100, y: 0, angle: -45, cad: { codes: ['PH40/M', 'TR30/M', 'head:pbs'], depth: 20 } },
      ...detectors(0, { depth: 20 }),
    ],
    heights: [72.098, 72.098, 72.098, 72.098],
    angles: [0, -45, 180, -90],
    rays: [0.5, 0.5],
    waves: [0.4999999103, 0.4999999215],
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
    heights: [101.227],
    angles: [118.5],
    beams: [{ x: -298, y: 100 }],
  },
};

test('saved heads reopen as the catalog laser and cubes on the same beam', () => {
  for (const [name, old] of Object.entries(saved)) {
    const layout = restoreBoard(structuredClone(old.layout));
    assert.equal(layout.length, old.layout.length, name);
    assert.ok(validLayout(layout), name);
    assert.deepEqual(restoreBoard(JSON.parse(JSON.stringify(layout))), layout, name);
    for (const [i, p] of layout.entries()) {
      const { cad, ...controls } = old.layout[i];
      assert.deepEqual({ ...p, cad: undefined }, { ...controls, cad: undefined }, name);
      const below = cad.codes.slice(0, -1);
      const top = {
        laser: [...below, 'LMR1/M', 'AD11F', 'CPS635R'],
        splitter: [...below, 'BSH1/M'],
        pbs: [...below, 'BSH1/M'],
      }[p.type];
      assert.deepEqual(p.cad.codes, top ?? cad.codes, name);
      if (cad.travel) assert.deepEqual(p.cad.travel.slice(0, below.length), cad.travel.slice(0, -1));
    }
    const optics = opticalLayout(layout);
    for (const [i, p] of optics.entries()) {
      near(p.height, old.heights[i], 1e-9, name + ' height');
      near(p.angle, old.angles[i], 1e-9, name + ' angle');
    }
    // The output window moves forward along the old beam, past the AD11F.
    const source = optics[0];
    const start = old.beams?.[0] ?? old.layout[0];
    const a = (source.angle * Math.PI) / 180;
    const [dx, dy] = [source.x - start.x, source.y - start.y];
    near(dy * Math.cos(a) - dx * Math.sin(a), 0, 1e-9, name + ' beam line');
    near(dx * Math.cos(a) + dy * Math.sin(a), 14.986, 1e-9, name + ' window');
    if (!old.rays) continue;
    const rays = trace(optics, deckBounds);
    const waves = simulateWaves(optics, deckBounds, 256);
    for (const [i, id] of [3, 4].entries()) {
      near(rays.readings.get(id).detected, old.rays[i], 1e-9, name + ' rays');
      near(waves.images.get(id).power, old.waves[i], 1e-6, name + ' waves');
    }
  }
  for (const code of ['head:laser', 'head:splitter', 'head:pbs']) assert.equal(mounts[code], undefined);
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
