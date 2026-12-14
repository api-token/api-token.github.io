import test from 'node:test';
import assert from 'node:assert/strict';
import { cpuFields, simulateWaves, traceWaves } from '../src/waves.js';
import { coherentPairs, detectorGrid, planWaves, settleWaves } from '../src/gpuWaves.js';
import { makePart, mountedExample } from '../src/bench/layout.js';
import { deckBounds, opticalLayout } from '../src/bench/mounts.js';

function cpuMeasured(parts, size) {
  const measured = [];
  const fields = {
    ...cpuFields,
    aperture(ray, hit, bypassFloor) {
      const out = cpuFields.aperture(ray, hit, bypassFloor);
      const outside = out.bypass ? Infinity : 0;
      measured.push({ id: hit.element.part.id, through: out.through, outside, edge: out.edge });
      return out;
    },
  };
  traceWaves(parts, deckBounds, size, fields);
  return measured;
}

const bench = (name, change = () => {}) => {
  const layout = opticalLayout(mountedExample(name));
  change(layout);
  return layout;
};

function scenarios() {
  const iris = (change) => {
    const layout = [
      makePart(1, 'laser', -200, 0, { width: 10 }),
      makePart(2, 'iris', -190, 0, { opening: 5 }),
      makePart(3, 'detector', 200, 0),
    ];
    change(layout);
    return layout;
  };
  const cad = { codes: ['TTR001/M', 'LMR1/M'] };
  const stage = (travel) =>
    opticalLayout([
      makePart(1, 'laser', -225, 25, { width: 4, cad: { ...cad, travel } }),
      makePart(2, 'detector', 225, -25, { cad }),
    ]);
  return {
    'open iris': iris(() => {}),
    'closed iris': iris((l) => (l[1].opening = 0)),
    'light outside the iris mount': iris((l) => (l[1].height = 116)),
    'detector seen from behind': iris((l) => {
      l[1].height = 116;
      l[2].angle = 0;
    }),
    'transverse offset': [
      makePart(1, 'laser', -200, 0, { width: 6, height: 79 }),
      makePart(2, 'detector', 200, 4, { height: 76 }),
    ],
    'thin lens': bench('Thin lens'),
    'blue thin lens': bench('Thin lens', (l) => (l[0].wavelength = 450)),
    'Mach-Zehnder at 60 degrees': bench('Mach–Zehnder', (l) => (l[3].phase = 60)),
    'unequal splitters': bench('Mach–Zehnder', (l) => (l[1].reflectance = l[5].reflectance = 20)),
    'half-wave arm': bench('Mach–Zehnder', (l) => Object.assign(l[3], { type: 'half', axis: 45 })),
    'blocked arm': bench('Mach–Zehnder', (l) => (l[3].type = 'stop')),
    'tilted fringes': bench('Interference fringes'),
    'Michelson quarter wave': bench('Michelson', (l) => (l[2].piston = l[0].wavelength / 8)),
    'double pass': bench('Double pass'),
    'crossed polarizers': bench('Crossed polarizers'),
    'two lasers': [
      makePart(1, 'laser', -100, 0, { width: 8 }),
      makePart(2, 'laser', 0, -100, { angle: 90, width: 8 }),
      makePart(3, 'splitter', 0, 0),
      makePart(4, 'detector', 100, 0),
      makePart(5, 'phase', -50, 0),
    ],
    'near field': [makePart(1, 'laser', -400, 0, { width: 2 }), makePart(2, 'detector', 100, 0)],
    defocus: [
      makePart(1, 'laser', -100, 0, { width: 10 }),
      makePart(2, 'lens', 0, 0, { focal: 200 }),
      makePart(3, 'detector', 300, 0),
    ],
    'closed mirror loop': [
      makePart(1, 'laser', -100, 0, { width: 10 }),
      makePart(3, 'splitter', 0, 0, { angle: -45, reflectance: 1 }),
      makePart(4, 'mirror', 0, 150, { angle: -90 }),
      makePart(5, 'mirror', 0, -150, { angle: 90 }),
    ],
    'stage pitch': stage([{ pitch: 2 }, null]),
    'stage roll': stage([{ roll: 2 }, null]),
    'mirror tip': [
      makePart(1, 'laser', -100, 0, { width: 4 }),
      makePart(2, 'mirror', 0, 0, { tip: 1 }),
      makePart(3, 'detector', 0, 200, { angle: -90 }),
    ],
  };
}

test('the GPU plan reproduces the CPU beam tree, flags and detector framing', () => {
  for (const [name, parts] of Object.entries(scenarios())) {
    const size = 64;
    const cpu = simulateWaves(parts, deckBounds, size);
    const plan = planWaves(parts, deckBounds, size, cpuMeasured(parts, size));
    assert.equal(plan.result.limited, cpu.limited, name);
    assert.equal(plan.result.arrivals, cpu.arrivals, name);
    const images = [...cpu.images.values()];
    assert.equal(plan.detectors.length, images.length, name);
    let undersampled = plan.result.undersampled;
    for (const [k, d] of plan.detectors.entries()) {
      const image = images[k];
      if (!d.beams.length) {
        assert.equal(image.size, 129, name);
        continue;
      }
      const grid = detectorGrid(d.beams, d.clear, size);
      const pairs = coherentPairs(d.beams, grid);
      assert.deepEqual(
        [grid.x, grid.y, grid.step * grid.size],
        [image.x, image.y, image.span],
        name,
      );
      assert.equal(grid.undersampled || pairs.undersampled, image.undersampled, name);
      undersampled ||= image.undersampled;
    }
    assert.equal(undersampled, cpu.undersampled, name);
  }
});

test('the coherent phase constant is reduced in float64 before it reaches the GPU', () => {
  const lambda = 632.8e-6;
  const beam = (path) => ({
    path,
    u: 0,
    v: 0,
    du: 0,
    dv: 0,
    jones: [1, 0, 0, 0],
    source: 1,
    round: 0,
    field: { curvature: 0, wavelength: lambda },
  });
  const path = 1580279 * lambda + lambda / 4;
  const { pairs } = coherentPairs([beam(0), beam(path)], { x: 0, y: 0, step: 0.1 });
  assert.ok(Math.abs(pairs[0][4] - 0.25) < 1e-9, `${pairs[0][4]}`);
});

test('a plan that guessed an aperture wrong runs again with the measured powers', async () => {
  for (const name of [
    'light outside the iris mount',
    'closed iris',
    'Mach-Zehnder at 60 degrees',
  ]) {
    const parts = scenarios()[name];
    const truth = cpuMeasured(parts, 64);
    let runs = 0;
    const execute = async (plan) => {
      runs++;
      const measured = plan.ops
        .filter((op) => op.op === 'aperture')
        .map((op, k) =>
          truth[k]?.id === op.id ? truth[k] : { id: op.id, through: 1, outside: 0 },
        );
      return { measured, images: new Map() };
    };
    const settled = await settleWaves(parts, deckBounds, 64, execute);
    const cpu = simulateWaves(parts, deckBounds, 64);
    assert.equal(settled.result.arrivals, cpu.arrivals, name);
    assert.equal(settled.result.limited, cpu.limited, name);
    assert.equal(runs, name === 'light outside the iris mount' ? 2 : 1, name);
    runs = 0;
    await settleWaves(parts, deckBounds, 64, execute, settled.measured);
    assert.equal(runs, 1, name);
  }
});
