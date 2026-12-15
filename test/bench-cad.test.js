import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  catalogPart,
  example,
  makePart,
  mountedExample,
  mountedOptic,
  parts,
  validLayout,
  restoreBoard,
  fits,
} from '../src/bench/layout.js';
import {
  kit,
  mountOptics,
  stack,
  opticalLayout,
  attach,
  detachTop,
  onBoard,
  looseMount,
  deckBounds,
  splitComponent,
} from '../src/bench/mounts.js';
import { trace } from '../src/physics.js';
import { simulateWaves } from '../src/waves.js';

function check(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' ≠ ' + expected);
}

test('new assemblies seat the post mechanically without targeting a common optical axis', () => {
  for (const code of ['KM100', 'LMR05/M', 'LMR18/M', 'LMR1/M', 'LMR1.5/M', 'LMR2/M']) {
    const cad = kit(code);
    const { center, opening, maxDepth } = stack(cad);
    assert.ok(opening > 0 && maxDepth >= 10);
    assert.equal(cad.depth, undefined);
    assert.notEqual(center, 76);
    const loose = looseMount(cad);
    assert.ok(Math.abs(loose.yaw) >= 0.5 && Math.abs(loose.yaw) <= 3);
    assert.deepEqual(stack(loose), stack(cad));
  }
});

test('tray optics share a beam height and reopen with their own hardware', () => {
  const tray = Object.keys(parts).map((type, i) => mountedOptic(makePart(i + 1, type, i * 25, 0)));
  assert.deepEqual(restoreBoard(JSON.parse(JSON.stringify(tray))), tray);
  const source = tray.find((p) => p.type === 'laser');
  const mirror = tray.find((p) => p.type === 'mirror');
  const lens = tray.find((p) => p.type === 'lens');
  const height = stack(source.cad).center;
  for (const p of tray) {
    const assembly = stack(p.cad);
    check(assembly.center, height);
    if (assembly.top.part.head) {
      assert.equal(assembly.top.part.head, p.type);
      assert.deepEqual(mountOptics(assembly), []);
      assert.ok(!validLayout([makePart(p.id, 'lens', 0, 0, { cad: p.cad })]));
    } else {
      assert.ok(mountOptics(assembly).includes(p.type));
    }
  }
  assert.equal(lens.cad.codes.at(-1), 'LMR1/M');
  assert.deepEqual(mountOptics(stack(lens.cad)), ['lens', 'polarizer', 'quarter', 'half']);
  assert.deepEqual(mountOptics(stack(kit('LMR05/M'))), ['lens']);
  assert.equal(mirror.cad.codes.at(-1), 'KM100');
  assert.deepEqual(mountOptics(stack(mirror.cad)), ['mirror']);
  const result = trace(opticalLayout([source, mirror]));
  check(result.readings.get(mirror.id).incident, 1);
  check(result.readings.get(source.id).incident, 1);
});

test('the catalog laser and cubes stay on the 65.098 mm row and feed both arms', () => {
  const mounted = (id, type, x, y, angle = 0) =>
    mountedOptic(makePart(id, type, x, y, { angle }), true);
  assert.deepEqual(mounted(1, 'laser', 0, 0).cad.codes, [
    'PH40/M',
    'TR30/M',
    'LMR1/M',
    'AD11F',
    'CPS635R',
  ]);
  for (const type of ['laser', 'splitter', 'pbs'])
    check(stack(mounted(1, type, 0, 0).cad).center, 65.098);
  for (const [type, code] of [
    ['splitter', 'BS013'],
    ['pbs', 'PBS251'],
  ]) {
    const cube = mounted(2, type, 0, 0, -45);
    assert.deepEqual(cube.cad.codes, ['PH40/M', 'TR30/M', 'BSH1/M', code]);
    const layout = [
      { ...mounted(1, 'laser', -200, 0), axis: 45 },
      cube,
      mounted(3, 'detector', 200, 0, 180),
      mounted(4, 'detector', 0, 200, -90),
    ];
    assert.ok(validLayout(layout), type);
    const optics = opticalLayout(layout);
    const rays = trace(optics, deckBounds);
    const waves = simulateWaves(optics, deckBounds, 256);
    for (const id of [3, 4]) {
      check(rays.readings.get(id).detected, 0.5);
      check(waves.images.get(id).power, 0.5, 1e-4);
    }
  }
});

test('each catalog optic stands alone, takes its stock post and leaves it when removed', () => {
  for (const [type, code] of [
    ['iris', 'SM1D25'],
    ['detector', 'DET36A2'],
    ['stop', 'BT610/M'],
    ['phase', 'EO-PM-NR-C1'],
  ]) {
    const lone = catalogPart(1, { codes: [code] });
    assert.equal(lone.type, type);
    assert.ok(validLayout([lone]), code);
    const mounted = mountedOptic(lone);
    assert.equal(mounted.cad.codes.at(-1), code);
    check(stack(mounted.cad).center, 65.098);
    assert.ok(validLayout([mounted]), code);
    const top = mounted.cad.codes.length - 1;
    const { remaining } = splitComponent(mounted, top);
    assert.equal(remaining.type, 'hardware');
    assert.deepEqual(remaining.cad.codes, mounted.cad.codes.slice(0, top));
    assert.ok(validLayout([remaining]), code);
    const back = attach(remaining, catalogPart(0, { codes: [code] }));
    assert.equal(back.type, type);
    assert.deepEqual(back.cad.codes, mounted.cad.codes);
    check(stack(back.cad).center, 65.098);
    assert.equal(attach(remaining, makePart(0, 'hardware', 0, 0, { cad: { codes: [code] } })), null);
  }
});

test('a BSH1/M platform is hardware until a matching cube clamps into its seat', () => {
  const part = (code) => catalogPart(0, { codes: [code] });
  const post = (...codes) =>
    makePart(1, 'hardware', 0, 0, { cad: { codes: ['PH40/M', 'TR30/M', ...codes] } });
  const empty = post('BSH1/M');
  assert.equal(part('BSH1/M').type, 'hardware');
  assert.ok(validLayout([empty]));
  for (const type of Object.keys(parts))
    assert.equal(validLayout([{ ...makePart(1, type, 0, 0), cad: empty.cad }]), false, type);
  for (const code of ['TR30/M', 'LMR1/M', 'KM100', 'BSH1/M', 'CPS635R'])
    assert.equal(attach(empty, part(code)), null, code);
  for (const base of [post(), post('LMR1/M'), post('LMR1/M', 'AD11F'), post('KM100')])
    assert.equal(attach(base, part('BS013')), null, base.cad.codes.at(-1));
  for (const [code, type] of [
    ['BS013', 'splitter'],
    ['PBS251', 'pbs'],
  ]) {
    assert.equal(part(code).type, type);
    const cube = attach(empty, part(code));
    assert.equal(cube.type, type);
    assert.deepEqual(cube.cad.codes, ['PH40/M', 'TR30/M', 'BSH1/M', code]);
    assert.ok(validLayout([cube]), code);
    assert.deepEqual(restoreBoard(JSON.parse(JSON.stringify([cube]))), [cube]);
    // The cube sits in the pocket 6.35 mm above the post, and the seat holds one cube.
    check(stack(cube.cad).center, stack(empty.cad).top.y + 19.05);
    assert.equal(attach(cube, part('BS013')), null);
    // Removing the cube leaves the platform. Removing the platform takes the cube.
    const bare = splitComponent(cube, 3).remaining;
    assert.deepEqual([bare.type, bare.cad], ['hardware', empty.cad]);
    assert.deepEqual(attach(bare, part(code)), cube);
    const holder = splitComponent(cube, 2).remaining;
    assert.deepEqual([holder.type, holder.cad.codes], ['hardware', ['PH40/M', 'TR30/M']]);
  }
});

test('a saved mirror on a lens cell retains its original alignment', () => {
  const old = makePart(1, 'mirror', 50, -25, {
    cad: { ...kit('LMR1/M'), yaw: 2.5 },
    tilt: -0.25,
  });
  assert.deepEqual(restoreBoard([old]), [old]);
  assert.ok(!mountOptics(stack(old.cad)).includes('mirror'));
});

test('the mounted interferometer preserves both output ports and the phase response after reload', () => {
  const layout = JSON.parse(JSON.stringify(mountedExample('Mach–Zehnder')));
  assert.ok(validLayout(layout));
  assert.ok(layout.every((p) => p.cad && onBoard(p.cad)));
  for (const phase of [0, 45, 90, 180]) {
    layout.find((p) => p.type === 'phase').phase = phase;
    const { readings, absorbed } = trace(opticalLayout(layout));
    const power = Math.cos((phase * Math.PI) / 360) ** 2;
    check(readings.get(7).detected, power);
    check(readings.get(8).detected, 1 - power);
    check(absorbed, 0);
  }
});

test('a displaced LMR aperture clips the beam at the chord through the beam plane', () => {
  const layout = example('Thin lens');
  layout[0].width = 24;
  layout[1].cad = kit('LMR1/M');
  const radius = 22.9108 / 2;
  for (const offset of [0, 5, 9]) {
    layout[1].cad.depth = 16.098 + offset;
    const result = trace(opticalLayout(layout));
    const fraction = Math.sqrt(radius ** 2 - offset ** 2) / 12;
    check(result.readings.get(3).detected, fraction, 0.001);
    check(result.absorbed, 1 - fraction, 0.001);
  }
});

test('a free CAD model and an M4 part on a holder round trip without becoming optical elements', () => {
  const layout = [
    makePart(1, 'hardware', 0, 0, { cad: { codes: ['arbitrary/model'], face: 4 } }),
    makePart(2, 'hardware', 100, 0, {
      cad: { codes: ['PH40/M', 'TR30/M', 'KCB1/M'], tap: { type: 'M4', index: 7, side: -1 } },
    }),
  ];
  assert.ok(validLayout(JSON.parse(JSON.stringify(layout))));
  assert.deepEqual(opticalLayout(layout), []);
  layout[1].cad.tap.type = '8-32';
  assert.ok(!validLayout(layout));
});

test('thread, stage center and post insertion are enforced on the breadboard', () => {
  const cad = { codes: ['PH40/M', 'TR30/M', 'MS1/M', 'LMR1/M'], depth: 20 };
  const lens = makePart(1, 'lens', 0, 0, { cad });
  assert.ok(validLayout([lens]));
  check(stack(cad).center, 40 + 30 - 20 + 15.24 + 22.098);
  for (const depth of [9, 28, NaN]) assert.ok(!validLayout([{ ...lens, cad: { ...cad, depth } }]));
  for (const codes of [
    [],
    ['TR2', 'LMR1/M'],
    ['TR30/M', 'LMR1'],
    ['PH40/M', 'LMR1/M'],
    ['TR30/M', 'KM100'],
    ['unknown'],
  ]) {
    assert.ok(!validLayout([{ ...lens, cad: { codes } }]));
  }
  assert.ok(!validLayout([makePart(2, 'hardware', 0, 0)]));
});

const hardware = (code, id = 1) => makePart(id, 'hardware', 0, 0, { cad: { codes: [code] } });
test('a holder, clamp, stage and off-center M4 mount share one base and preserve the mounting hole', () => {
  const base = { ...hardware('BA1/M'), angle: 90, x: 100, y: 50 };
  const holder = attach(base, hardware('PH40/M'));
  const post = attach(holder, hardware('TR30/M'));
  const stage = attach(post, hardware('MS1/M'));
  const mount = attach(stage, hardware('LMR1/M'), 4);
  assert.ok(validLayout([mount]));
  assert.deepEqual(mount.cad.ports, [0, 0, 0, 4]);
  assert.equal(attach(stage, hardware('LMR1/M'), 5), null);
  assert.equal(attach(stage, hardware('LMR1'), 4), null);
  assert.equal(attach(holder, hardware('LMR1/M')), null);
  const lens = makePart(base.id, 'lens', 100, 50, { angle: 90, cad: mount.cad });
  const [axis] = opticalLayout([lens]);
  check(axis.x, 100 + 6.2484 + 0.13663);
  check(axis.y, 50 + 25 + 6.2484 - 0.07243);
  check(axis.height, 10 + 40 + 30 - 27 + 15.24 + 22.098);
  assert.deepEqual(restoreBoard([lens]), [lens]);
  assert.deepEqual(stack(detachTop(mount.cad)), stack(stage.cad));
  assert.equal(validLayout([{ ...mount, cad: { ...mount.cad, ports: [0, 0, 0, 5] } }]), false);
});

test('rotating the KM100 moves its face around its mounting hole without shifting the holder', () => {
  const p = makePart(1, 'mirror', 25, -50, { angle: 45, cad: { ...kit('KM100'), yaw: 45 } });
  const [mirror] = opticalLayout([p]);
  check(mirror.x, 25);
  check(mirror.y, -50 + 15.9893);
  check(mirror.angle, 90);
  check(mirror.height, 68.4);
  assert.deepEqual(
    stack(p.cad).items.map((item) => [item.x, item.z]),
    [
      [0, 0],
      [0, 0],
      [0, 0],
    ],
  );
});

test('a manually chosen source height changes the illuminated chord and the ray display', () => {
  const source = makePart(1, 'laser', -75, 0, { cad: kit('LMR1/M'), width: 10 });
  const detector = makePart(2, 'detector', 75, 0, { cad: { ...kit('LMR1/M'), depth: 10 } });
  const power = () => trace(opticalLayout([source, detector]));
  check(power().readings.get(2).detected, 0);
  check(power().segments[0].height, 65.098);
  source.cad.depth = 10;
  check(power().readings.get(2).detected, 1);
  check(power().segments[0].height, 82.098);
  source.cad.yaw = 10;
  check(power().readings.get(2).detected, 0);
});

test('only actual grid holes accept a base, including neighboring taps and all four edges', () => {
  const base = hardware('PH40/M');
  const other = hardware('PH30/M', 2);
  assert.ok(!fits([base], other));
  assert.ok(!fits([base], { ...other, x: 24 }));
  assert.ok(fits([base], { ...other, x: 25 }));
  for (const x of [-575, 600]) for (const y of [-275, 300]) assert.ok(fits([], { ...base, x, y }));
  for (const x of [-600, 625]) assert.ok(!fits([], { ...base, x }));
  const part = makePart(1, 'laser', 600, 0, { cad: kit('LMR1/M') });
  check(trace(opticalLayout([part]), deckBounds).segments[0].x2, 612.5);
});

test('legacy standalone optics reopen as mounted roles on the nearest grid hole', () => {
  const old = example('Thin lens');
  old[1].x = -32;
  const migrated = restoreBoard(old);
  assert.equal(migrated.length, 3);
  assert.equal(migrated[1].x, -25);
  assert.ok(migrated.every((p) => p.cad.codes.at(-1) === 'LMR1/M'));
  assert.deepEqual(restoreBoard(migrated), migrated);
});

test('a confirmed tap can join an existing post or stage without a prebuilt holder kit', () => {
  const custom = hardware('custom');
  custom.cad.tap = { type: 'M4', index: 7, side: -1 };
  const post = hardware('TR50/M');
  const stage = attach(post, hardware('MS1/M'));
  assert.ok(attach(post, custom));
  assert.ok(attach(stage, custom, 2));
  assert.equal(attach(hardware('TR2'), custom), null);
  assert.equal(attach(post, hardware('custom')), null);
  assert.equal(onBoard(custom.cad), false);
});
