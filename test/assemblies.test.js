import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  boardHoles,
  catalogPart,
  fits,
  makePart,
  restoreBoard,
  validLayout,
} from '../src/bench/layout.js';
import {
  attach,
  detachTop,
  mounts,
  onBoard,
  rotatedPort,
  stack,
  validMount,
} from '../src/bench/mounts.js';
import { benchCatalog, readBenchModel } from '../src/bench/models.js';
import { breadboards } from '../src/bench/breadboards.js';
import { axialParts } from '../src/bench/axialParts.js';

const part = (code, angle = 0) => makePart(1, 'hardware', 0, 0, { angle, cad: { codes: [code] } });
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);
function build(first, ...codes) {
  let p = part(first);
  for (const code of codes) {
    p = attach(p, part(code));
    assert.ok(p, code);
  }
  return p;
}
function roundTrip(p) {
  assert.ok(validLayout([p]));
  assert.deepEqual(restoreBoard(JSON.parse(JSON.stringify([p]))), [p]);
}

test('multiple payloads share a stage without reusing holes or changing parent frames', () => {
  const base = build('DTS25/M', 'TR30/M', 'KM100');
  const branch = build('PH40/M', 'TR30/M', 'LMR1/M');
  branch.cad.depth = 17;
  assert.equal(attach(base, branch, 0, 0), null);
  const both = attach(base, branch, 4, 0);
  assert.deepEqual(both.cad.parents, [0, 1, 0, 3, 4]);
  const { top, items } = stack(both.cad);
  close(top.y, 20 + 40 + 30 - 17);
  close(top.x, -25);
  close(top.z, -25);
  close(items[2].y, 50);
  roundTrip(both);
  const copy = structuredClone(both);
  copy.cad.ports[2] = 0;
  assert.ok(!validLayout([copy]));
  for (const parents of [
    [0, 1, 4, 3, 4],
    [0, 1, 2, 3],
    [0, 1, null, 3, 4],
  ]) {
    assert.ok(!validLayout([{ ...both, cad: { ...both.cad, parents } }]));
  }
  const intermediate = detachTop(detachTop(detachTop(both.cad)));
  assert.deepEqual(intermediate, base.cad);
});

test('pattern joints reserve their screws and covered holes in either assembly order', () => {
  const platform = build('DTS25/M', 'RP01/M');
  for (const port of [0, 1, 4, 5, 9]) assert.equal(attach(platform, part('PH30/M'), port, 0), null);
  const occupied = attach(part('DTS25/M'), part('TR30/M'), 5);
  assert.equal(attach(occupied, part('RP01/M'), 0, 0), null);
  const board = build('MB1015/M', 'RP005/M');
  const { top, items } = stack(board.cad);
  assert.equal(items[0].used.size, 4);
  close(top.x, -50);
  close(top.z, -25);
  const spare = attach(board, part('TR30/M'), 23, 0);
  roundTrip(spare);
  assert.equal(attach(spare, part('TR30/M'), 23, 0), null);
  assert.equal(attach(part('MB1015/M'), part('TR2')), null);
  roundTrip(build('MB4', 'TR2', 'KM100'));
  assert.equal(onBoard(part('MB4').cad), false);
  roundTrip(build('MSB1015/M', 'KM05/M'));
});

test('reversing a PT stage swaps bolt references without moving the pair', () => {
  const assembly = build('PT101/M', 'PT1/M');
  const { items, top } = stack(assembly.cad);
  assert.equal(rotatedPort(items[0], top, 90), -1);
  const port = rotatedPort(items[0], top, 180);
  assert.equal(port, 1);
  const reversed = stack({ ...assembly.cad, turns: [180], ports: [port] }).top;
  assert.deepEqual(reversed.pair.holes, top.pair.holes.slice().reverse());
  assert.equal(rotatedPort(items[0], reversed, 0), 0);
});

test('secondary board grids have distinct taps, accessible bolts and no duplicate holes', () => {
  for (const [code, profile] of Object.entries(breadboards)) {
    const holes = new Set(profile.sockets.map(({ x, z }) => [x, z].join(',')));
    assert.equal(holes.size, profile.sockets.length, code);
    for (const [x, z] of profile.deckHoles ?? []) assert.ok(!holes.has([x, z].join(',')), code);
    if (!profile.deckHoles) {
      assert.equal(onBoard(part(code).cad), false, code);
      continue;
    }
    const board = part(code);
    assert.ok(onBoard(board.cad));
    assert.ok(
      boardHoles(board).every(({ x, y }) => x % 25 === 0 && y % 25 === 0),
      code,
    );
  }
  const board = part('MB1015/M');
  assert.equal(fits([board], { ...part('TR30/M'), id: 2, x: 75 }), false);
  assert.equal(fits([board], { ...part('TR30/M'), id: 2, x: 100 }), true);
  // Check the actual counterbores, including a board bolted to the last row.
  assert.equal(fits([], { ...board, x: 550 }), true);
  assert.equal(fits([], { ...board, x: 575 }), false);
  assert.ok(fits([], part('MB60120/M')));
});

test('matched rods bridge two plates, including plate adapters and independent end threads', () => {
  const start = build('TR30/M', 'CP02/M');
  const rods = attach(start, part('ER2-P4'));
  assert.equal(stack(rods.cad).top.pair.holes.length, 4);
  assert.equal(attach(rods, part('ER1'), 0, 1), null);
  assert.equal(attach(rods, part('LCP34/M')), null);
  assert.equal(attach(start, part('SR2-P4')), null);
  assert.equal(attach(start, part('ER025')), null);
  const cage = attach(rods, part('CP33/M'));
  const front = attach(cage, part('SM1L10'));
  const both = attach(front, part('SM1L05'), 5, 1);
  roundTrip(both);
  const { items } = stack(both.cad);
  close(items[2].x, -4.445);
  close(items[3].x, 50.8 - 8.89);
  close(items[3].y, 30);
  close(items[4].x, items[3].x + 4.445 + 26.162 / 2);
  close(items[5].x, -4.445 - 13.462 / 2);
  assert.equal(items[5].angle, 180);
  assert.equal(attach(both, part('SM1L10'), 5, 1), null);
  assert.equal(attach(both, part('ER1'), 1, 3), null);
  const moved = { ...cage.cad, depths: [null, null, 25] };
  close(stack(moved).top.x, 25 - 4.445);
  assert.throws(() => stack({ ...moved, depths: [null, null, 50] }));
  assert.throws(() => stack({ ...moved, turns: [0, 45, 0] }));
  roundTrip(
    build('TR30/M', 'LCP01/M', 'ER3-P4', 'LCP33/M', 'ER2-P4', 'SP05/M', 'SR1-P4', 'SP06/M'),
  );
});

test('thin plates use the actual rod span and only expose threaded faces', () => {
  roundTrip(build('CP4S', 'ER2-P4', 'LCP6X', 'ER2-P4', 'LCP8S', 'SM2L10'));
  assert.equal(attach(build('CP4S', 'ER2-P4'), part('LCP4S')), null);
  roundTrip(build('LCP4S', 'ER1-P4', 'LCP6S', 'SM2L05'));
  assert.equal(attach(build('LCP6S', 'SM2L05'), part('SM2L05'), undefined, 0), null);
  assert.ok(attach(part('CP6T'), part('ER025')));
  assert.equal(attach(part('CP8T'), part('ER025')), null);
  assert.equal(attach(part('TR30/M'), part('CP6T')), null);
  for (const code of ['CPM05', 'CPN06', 'CPM18', 'CPN20']) {
    roundTrip(build('CP38', 'ER1-P4', code));
    assert.equal(attach(part(code), part('SM05L05')), null);
    assert.equal(attach(part(code), part('SR1')), null);
  }
});

test('cage mounts align the post, rod and tube axes with the plate', () => {
  const plate = build('TR30/M', 'LCP04', 'ER2-P4', 'LCP11');
  const tube = attach(plate, part('SM2M10'));
  roundTrip(tube);
  close(stack(tube.cad).top.y, 30 + 35.56);
  close(stack(tube.cad).top.x, 50.8 - 6.35 + 12.7);
  roundTrip(build('TR2', 'CP16', 'ER2-P4', 'CP44F-B', 'SM1L05-P5'));
  close(stack(build('CP44F', 'SM1L05-P5').cad).top.x, 15.853 - 3.175 + 13.462 / 2);
  roundTrip(build('SP03', 'SR1-P4', 'SP04/M', 'SM05L05'));
  assert.equal(attach(part('CP16'), part('SM1L10')), null);
  assert.equal(attach(part('SP03'), part('SM05L05')), null);
});

test('SM1 spacers seat on both shoulders and terminal tubes stop at the lip', () => {
  const spacer = build('CP07', 'SM1S15');
  const terminal = attach(spacer, part('SM1L10E'));
  roundTrip(terminal);
  close(stack(terminal.cad).top.x, 4.445 + 38.1 + 26.416 / 2);
  assert.equal(attach(terminal, part('SM1L10')), null);
  assert.equal(attach(spacer, part('SM1L10-P5'), 0), null);
  assert.equal(attach(part('CP4S'), part('SM1L05E')), null);
  roundTrip(build('SM1RC/M', 'SM1S10', 'SM1M10', 'SM1L10-P5'));
  roundTrip(build('SM1M10', 'SM1T4', 'SM1M05'));
  roundTrip(build('SM2E60', 'SM2V15', 'SM2L05'));
  assert.equal(attach(part('SM2RC/M'), part('SM2V15')), null);
});

test('plates can share a rod set and retain independent, nonoverlapping positions', () => {
  const cage = build('TR30/M', 'CP02/M', 'ER2-P4', 'CP33/M');
  const second = attach(cage, part('CP02/M'), 0, 2);
  close(stack(second.cad).top.x, 50.8 - 2 * 8.89);
  const moved = { ...second, cad: { ...second.cad, depths: [null, null, 40, 20] } };
  roundTrip(moved);
  assert.throws(() => stack({ ...moved.cad, depths: [null, null, 25, 20] }), /Overlapping/);
  assert.deepEqual(detachTop(second.cad), cage.cad);
  const short = build('CP02/M', 'ER1-P4', 'CP02/M');
  assert.equal(attach(short, part('CP02/M'), 0, 1), null);
});

test('nearby clearance holes remain unavailable when two posts would intersect', () => {
  const plate = build('BA2/M', 'PH40/M');
  assert.equal(attach(plate, part('PH40/M'), 1, 0), null);
  const moved = build('RLA150/M', 'RC1');
  moved.cad.depths = [50];
  const centered = attach(moved, part('RC2/M'), 0, 0);
  roundTrip(centered);
  close(stack(centered.cad).top.x, 0);
});

test('one rod occupies one bore and a complete set can carry another plate', () => {
  let p = build('TR30/M', 'CP02/M', 'ER2');
  assert.equal(attach(p, part('CP02/M')), null);
  assert.equal(attach(p, part('ER2-P4'), undefined, 1), null);
  for (let i = 1; i < 4; i++) p = attach(p, part('ER2'), i, 1);
  const far = attach(p, part('CP33/M'));
  roundTrip(far);
  close(stack(far.cad).top.y, 30);
  close(stack(far.cad).top.z, 0);
});

test('SM joints match size and sex, consume both faces, and preserve the mount clocking', () => {
  const start = build('TR30/M', 'LMR1/M');
  start.cad.yaw = 90;
  const tube = attach(start, part('SM1L10'));
  roundTrip(tube);
  close(stack(tube.cad).top.z, -5.08 - 26.162 / 2);
  assert.equal(attach(start, part('SM2L10')), null);
  assert.equal(attach(start, part('SM1M10')), null);
  assert.equal(attach(tube, part('SM1M10')), null);
  assert.equal(attach(tube, part('SM1L10'), 0), null);
  roundTrip(build('TR30/M', 'CP02/M', 'SM1A2', 'SM2L10', 'SM2T2', 'SM2M20'));
  for (const [code, p] of Object.entries(axialParts)) {
    if (p.kind !== 'tube' || !p.thread) continue;
    const holder = p.thread === 'Ø11' ? 'AD11F' : p.thread + 'RC/M';
    const clamp = mounts[holder].sockets.find((s) => s.type === 'tubeClamp');
    const fits = attach(part(holder), catalogPart(1, { codes: [code] }));
    assert.equal(!!fits, !p.sleeved && p.length >= clamp.width, code);
  }
});

test('carriers slide on the rail, stay within travel, and cannot overlap', () => {
  const base = build('RLA150/M', 'RC2/M', 'PH40/M', 'TR30/M', 'SM1RC/M', 'SM1L10');
  assert.equal(boardHoles(base).length, 5);
  assert.equal(attach(part('RLA150/M'), part('PH40/M')), null);
  assert.equal(attach(base, part('RC1'), 1, 0), null);
  const both = attach(base, part('RC1'), undefined, 0);
  roundTrip(both);
  const { items, top } = stack(both.cad);
  close(items[2].y, 19.05);
  close(items[5].y, 19.05 + 40 + 30 - 27 + 22.098);
  close(top.x, -50);
  const depth = (x) => ({ ...both.cad, depths: [0, null, 15, null, 5, x] });
  roundTrip({ ...both, cad: depth(-45) });
  assert.throws(() => stack(depth(-70)));
  assert.throws(() => stack(depth(0)));
  roundTrip(build('RLA075/M', 'RCA7', 'ER1-P4', 'CP02/M'));
});

test('illustrations for each new joint family load without a STEP folder', async () => {
  const catalog = benchCatalog();
  for (const code of [
    'CF125',
    'BE1/M',
    'SM1A2',
    'LCP33/M',
    'PT101/M',
    'PT1/M',
    'PR005/M',
    'MB1015/M',
    'BA2/M',
    'CP11/M',
    'LCP01/M',
    'ER2-P4',
    'SM1L10',
    'SM1RC/M',
    'RLA150/M',
    'RC1',
  ]) {
    assert.ok(catalog.get(code)?.illustrated, code);
    const model = await readBenchModel(code);
    assert.ok(model.geometry.attributes.position.array.every(Number.isFinite), code);
    assert.ok(model.geometry.attributes.position.count, code);
    model.geometry.dispose();
  }
});

test('an offset post holder reserves the tap under its post in either order', () => {
  const holder = attach(part('MB1015/M'), part('UPH40/M'), 4);
  const post = attach(holder, part('TR30/M'));
  assert.ok(post);
  assert.equal(attach(post, part('TR30/M'), 0, 0), null);
  const first = attach(part('MB1015/M'), part('TR30/M'), 0);
  assert.equal(attach(first, build('UPH40/M', 'TR30/M'), 4, 0), null);
  assert.ok(attach(first, build('UPH40/M', 'TR30/M'), 5, 0));
  const inchHolder = attach(part('MB4'), part('UPH1'), 4);
  const inchPost = attach(inchHolder, part('TR2'));
  assert.ok(inchPost);
  assert.equal(attach(inchPost, part('TR2'), 0, 0), null);
  const inchFirst = attach(part('MB4'), part('TR2'), 0);
  assert.equal(attach(inchFirst, build('UPH1', 'TR2'), 4, 0), null);
  assert.ok(attach(inchFirst, build('UPH1', 'TR2'), 5, 0));
});

test('pillar posts keep their full diameter clear of each other', () => {
  const pillar = attach(part('BA2/M'), part('P25/M'), 0);
  assert.ok(pillar);
  assert.equal(attach(pillar, part('P25/M'), 1, 0), null);
  const pedestal = attach(part('BA2/M'), part('RS1P/M'), 0);
  assert.equal(attach(pedestal, part('RS1P/M'), 1, 0), null);
});

test('detaching from an optical mount returns its clocking to the mount rotation', () => {
  const start = build('TR30/M', 'LMR1/M');
  start.cad.yaw = 90;
  const tube = attach(start, part('SM1L10'));
  const back = detachTop(tube.cad);
  assert.deepEqual(back, start.cad);
  const lens = build('MB1015/M', 'TR30/M', 'LMR1/M');
  lens.cad.yaw = 2;
  const sibling = attach(lens, part('TR30/M'), 1, 0);
  assert.equal(sibling.cad.yaw, undefined);
  const restored = detachTop(sibling.cad);
  assert.deepEqual(restored, lens.cad);
  assert.ok(validMount({ ...lens, cad: restored }));
  assert.equal(stack(restored).top.angle + restored.yaw, stack(sibling.cad).items[2].angle);
});

test('a cage plate with one SM tube attaches by its free threaded face', () => {
  const plate = attach(part('CP02/M'), part('SM1L10'), 4);
  const joined = attach(part('SM1L10'), plate);
  assert.ok(joined);
  roundTrip(joined);
  const { items } = stack(joined.cad);
  assert.deepEqual(
    items.map((item) => item.angle),
    [0, 180, 180],
  );
  close(items[1].x, -13.081 - 4.445);
  close(items[2].x, items[1].x - 4.445 - 13.081);
  const withRods = attach(attach(part('CP02/M'), part('ER2-P4'), 0), part('SM1L10'), 4, 0);
  const mounted = attach(part('SM1L10'), withRods);
  assert.ok(mounted);
  const afterDetach = { ...mounted, cad: detachTop(mounted.cad) };
  roundTrip(afterDetach);
  assert.deepEqual(
    stack(afterDetach.cad).items.map((item) => item.angle),
    [0, 180, 180],
  );
  const full = attach(plate, part('SM1L05'), 5, 0);
  assert.ok(full);
  assert.equal(attach(part('SM1L10'), full), null);
});

test('a quarter-turned rail leaves the next tap free for a post', () => {
  const rail = { ...part('RLA150/M'), angle: 90 };
  const post = makePart(2, 'hardware', 25, 0, { cad: { codes: ['TR30/M'] } });
  assert.ok(fits([rail], post));
  assert.ok(validLayout([rail, post]));
});
