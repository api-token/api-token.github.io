import assert from 'node:assert/strict';
import test from 'node:test';

import { createDesignTools } from '../src/bench/ai/tools.js';
import { makePart, validLayout } from '../src/bench/layout.js';
import { attach, attachDroppingSupport, kit } from '../src/bench/mounts.js';
import { findParts, partEntries } from '../src/bench/partCatalog.js';

const entries = partEntries(
  new Map(['PH40/M', 'TR30/M', 'KM100'].map((code) => [code, { title: code, category: 'posts' }])),
);
const loose = (code) => makePart(0, 'hardware', 0, 0, { cad: { codes: [code] } });
const catalog = {
  find: (query, limit) => findParts(entries, query).results.slice(0, limit),
  entry: (id) => entries.find((e) => e.id === id),
  template: (e) =>
    e.kind === 'optic'
      ? structuredClone(e.part)
      : e.kind === 'kit'
        ? makePart(0, 'hardware', 0, 0, { cad: kit(e.code) })
        : loose(e.code),
  fitFor: (e, base, index) =>
    e.kind === 'hardware'
      ? attach(base, loose(e.code), undefined, index)
      : attachDroppingSupport(base, e.part, undefined, index),
};

function setup(initial = []) {
  const board = {
    parts: initial,
    applied: 0,
    layout: () => board.parts,
    apply(next) {
      if (!validLayout(next)) return false;
      board.parts = next;
      board.applied++;
      return true;
    },
    readings: async () => ({
      detectors: board.parts
        .filter((p) => p.type === 'detector')
        .map((p, i) => ({ id: p.id, label: 'D' + (i + 1), power_mW: 0.5 })),
      warning: '',
    }),
  };
  const tools = createDesignTools({ board, catalog });
  const call = (name, args = {}) => tools[name].run(args);
  return { board, tools, call };
}

test('every tool declares a schema and whether it edits the board', () => {
  const { tools } = setup();
  for (const [name, tool] of Object.entries(tools)) {
    assert.equal(tool.parameters.type, 'object', name);
    assert.ok(tool.description, name);
    assert.equal(typeof tool.mutates, 'boolean', name);
  }
  assert.deepEqual(
    Object.keys(tools).filter((name) => tools[name].mutates),
    ['place_part', 'mount_part', 'move_part', 'rotate_part', 'set_property', 'remove_part'],
  );
});

test('search_parts returns compact matches with how each one mounts', async () => {
  const { call } = setup();
  const found = await call('search_parts', { query: 'mirror' });
  assert.equal(found.ok, true);
  assert.deepEqual(found.results, [
    { id: 'optic:mirror', name: 'Mounted mirror', purpose: 'Reflects a beam.', mount: 'optic' },
    {
      id: 'KM100',
      name: 'Kinematic mirror mount',
      purpose: 'Tilts a mirror to steer a beam.',
      mount: 'attach',
    },
    {
      id: 'kit:KM100',
      name: 'Kinematic mirror mount on a post',
      purpose: 'Empty mount on a 30 mm post and 40 mm post holder.',
      mount: 'kit',
    },
  ]);
  assert.equal('more' in found, false);
  const exact = await call('search_parts', { query: 'KM100' });
  assert.equal(exact.results[0].id, 'KM100', 'exact SKU stays first');
  const holder = await call('search_parts', { query: 'PH40/M' });
  assert.equal(holder.results[0].mount, 'board');
  const splitter = await call('search_parts', { query: '50:50 splitter' });
  assert.equal(splitter.results[0].id, 'optic:splitter');
  const lens = await call('search_parts', { query: 'converging lens' });
  assert.equal(lens.results[0].id, 'optic:lens');
});

test('search_parts returns 5 matches by default, at most 10, and flags more', async () => {
  const { call } = setup();
  const first = await call('search_parts', { query: '' });
  assert.equal(first.results.length, 5);
  assert.equal(first.more, true);
  const capped = await call('search_parts', { query: '', limit: 50 });
  assert.equal(capped.results.length, 10);
  const one = await call('search_parts', { query: 'mirror', limit: 1 });
  assert.deepEqual([one.results.length, one.more], [1, true]);
});

test('get_part_details describes one entry in full', async () => {
  const { call } = setup();
  const mirror = await call('get_part_details', { entry_id: 'optic:mirror' });
  assert.equal(mirror.ok, true, mirror.error);
  assert.deepEqual(
    [mirror.kind, mirror.mount, mirror.default_angle, mirror.components],
    ['optic', 'optic', 180, ['PH30/M', 'TR30/M', 'KM100']],
  );
  assert.match(mirror.description, /Includes a mount, post and holder/);
  assert.deepEqual(mirror.properties, { tip: 0, tilt: 0, piston: 0 });
  assert.deepEqual(mirror.optic.face, [-16, 0, 180], 'the mirror sits 16 mm ahead of its post');
  const mount = await call('get_part_details', { entry_id: 'KM100' });
  assert.deepEqual([mount.kind, mount.mount, mount.sku], ['hardware', 'attach', 'KM100']);
  assert.equal('optic' in mount, false);
  const unknown = await call('get_part_details', { entry_id: 'optic:telescope' });
  assert.match(unknown.error, /Unknown entry_id/);
});

test('place_part bolts an entry to a free hole and reports it', async () => {
  const { board, call } = setup();
  const placed = await call('place_part', { entry_id: 'optic:mirror', x: -250, y: 75 });
  assert.equal(placed.ok, true, placed.error);
  assert.equal(placed.summary, 'Placed Mounted mirror #1 at (−250, 75) mm, 180°');
  assert.deepEqual(placed.at, [-250, 75, 180]);
  assert.deepEqual(placed.face, [-266, 75, 180], 'the result shows the face offset');
  assert.deepEqual(
    board.parts.map(({ id, type, x, y }) => [id, type, x, y]),
    [[1, 'mirror', -250, 75]],
  );
  const turned = await call('place_part', { entry_id: 'optic:laser', x: -450, y: 75, angle: 90 });
  assert.equal(turned.ok, true, turned.error);
  assert.equal(board.parts[1].id, 2);
  assert.equal(board.parts[1].angle, 90);
});

test('place_part sets properties in the same call', async () => {
  const { board, call } = setup();
  const lens = await call('place_part', {
    entry_id: 'optic:lens',
    x: 0,
    y: 0,
    properties: { focal: -300 },
  });
  assert.equal(lens.ok, true, lens.error);
  assert.match(lens.summary, /focal length −300 mm$/);
  assert.deepEqual(lens.at, [0, 0, 0]);
  assert.equal('face' in lens, false, 'a lens sits on its base hole');
  assert.equal(board.parts[0].focal, -300);

  const holder = await call('place_part', { entry_id: 'PH40/M', x: 100, y: 0 });
  assert.deepEqual(holder.components, ['PH40/M']);
  for (const [properties, error] of [
    [{ reflectance: 50 }, /no property "reflectance".*Settable: focal/],
    [{ focal: 5000 }, /from 100 to 1000 mm/],
    [{ focal: 'far' }, /focal must be a number/],
    [[250], /properties must be an object/],
  ]) {
    const result = await call('place_part', { entry_id: 'optic:lens', x: 200, y: 0, properties });
    assert.match(result.error, error);
  }
  const bare = await call('place_part', {
    entry_id: 'PH40/M',
    x: 200,
    y: 0,
    properties: { focal: 250 },
  });
  assert.match(bare.error, /bare hardware/);
  assert.equal(board.parts.length, 2);
});

test('place_part explains an occupied, off-grid or off-board hole', async () => {
  const { board, call } = setup();
  await call('place_part', { entry_id: 'optic:mirror', x: 0, y: 0 });
  const occupied = await call('place_part', { entry_id: 'optic:lens', x: 0, y: 0 });
  assert.equal(occupied.ok, false);
  assert.match(occupied.error, /overlaps #1.*nearest is \(/);
  const offGrid = await call('place_part', { entry_id: 'optic:lens', x: 10, y: 0 });
  assert.match(offGrid.error, /multiples of 25 mm.*Nearest hole: \(0, 0\)/);
  const offBoard = await call('place_part', { entry_id: 'optic:lens', x: 1000, y: 0 });
  assert.match(offBoard.error, /off the board.*x -575 to 600/);
  const badAngle = await call('place_part', { entry_id: 'optic:lens', x: 100, y: 0, angle: 12.5 });
  assert.match(badAngle.error, /whole number of degrees/);
  const unknown = await call('place_part', { entry_id: 'optic:telescope', x: 100, y: 0 });
  assert.match(unknown.error, /Unknown entry_id.*search_parts/);
  assert.equal(board.parts.length, 1);
});

test('place_part stops at the 48-assembly limit', async () => {
  const mirror = catalog.template(catalog.entry('optic:mirror'));
  const full = Array.from({ length: 48 }, (_, i) => ({
    ...structuredClone(mirror),
    id: i + 1,
    x: -575 + 25 * (i % 24),
    y: i < 24 ? -250 : 250,
  }));
  assert.ok(validLayout(full));
  const { board, call } = setup(full);
  const result = await call('place_part', { entry_id: 'optic:lens', x: 0, y: 0 });
  assert.equal(result.ok, false);
  assert.match(result.error, /at most 48.*remove_part/);
  assert.equal(board.parts.length, 48);
});

test('place_part sends hardware that cannot bolt down to mount_part', async () => {
  const { board, call } = setup();
  const mount = await call('place_part', { entry_id: 'KM100', x: 0, y: 0 });
  assert.equal(mount.ok, false);
  assert.match(mount.error, /^needs mount_part/);
  assert.equal(board.parts.length, 0);
});

test('mount_part puts an optic on a holder and refuses a mounted optic', async () => {
  const { board, call } = setup();
  await call('place_part', { entry_id: 'PH40/M', x: 100, y: 0 });
  assert.equal(board.parts[0].type, 'hardware');
  const mounted = await call('mount_part', { entry_id: 'optic:detector', base_id: 1 });
  assert.equal(mounted.ok, true, mounted.error);
  const [detector] = board.parts;
  assert.equal(detector.type, 'detector');
  assert.equal(detector.cad.codes[0], 'PH40/M');
  assert.ok(detector.cad.codes.length > 1);
  assert.match(mounted.summary, /^Attached Mounted detector to #1 at PH40\/M/);
  assert.deepEqual(mounted.components, detector.cad.codes);
  assert.deepEqual(mounted.at, [100, 0, 0]);
  assert.deepEqual(mounted.face, [89.3, 0, 180], 'the detector faces back along its post');

  const again = await call('mount_part', { entry_id: 'optic:mirror', base_id: 1 });
  assert.equal(again.ok, false);
  assert.match(again.error, /already holds a detector/);
  const missing = await call('mount_part', { entry_id: 'optic:mirror', base_id: 9 });
  assert.match(missing.error, /No assembly #9/);
});

test('mount_part reports a part that fits nowhere on the base', async () => {
  const { call } = setup();
  await call('place_part', { entry_id: 'PH40/M', x: 100, y: 0 });
  const result = await call('mount_part', { entry_id: 'PH40/M', base_id: 1 });
  assert.equal(result.ok, false);
  assert.match(result.error, /does not fit any free socket on #1 \(PH40\/M\)/);
});

test('move_part and rotate_part keep the assembly on free holes', async () => {
  const { board, call } = setup();
  await call('place_part', { entry_id: 'optic:mirror', x: 0, y: 0 });
  await call('place_part', { entry_id: 'optic:lens', x: 100, y: 0 });
  const moved = await call('move_part', { id: 1, x: -100, y: 50 });
  assert.equal(moved.ok, true, moved.error);
  assert.equal(moved.summary, 'Moved Mirror #1 to (−100, 50) mm');
  assert.deepEqual([moved.at, moved.face], [
    [-100, 50, 180],
    [-116, 50, 180],
  ]);
  assert.deepEqual([board.parts[0].x, board.parts[0].y], [-100, 50]);
  const blocked = await call('move_part', { id: 1, x: 100, y: 0 });
  assert.match(blocked.error, /overlaps #2/);

  const turned = await call('rotate_part', { id: 1, angle: 135 });
  assert.equal(turned.ok, true, turned.error);
  assert.equal(board.parts[0].angle, 135);
  assert.deepEqual([turned.at, turned.face], [
    [-100, 50, 135],
    [-111.3, 61.3, 135],
  ]);
  const wide = await call('rotate_part', { id: 1, angle: 200 });
  assert.match(wide.error, /-180 to 180/);
  assert.equal(board.parts[0].angle, 135);
});

test('set_property checks the key and range', async () => {
  const { board, call } = setup();
  await call('place_part', { entry_id: 'optic:lens', x: 0, y: 0 });
  const set = await call('set_property', { id: 1, key: 'focal', value: 200 });
  assert.equal(set.ok, true, set.error);
  assert.equal(board.parts[0].focal, 200);
  const diverging = await call('set_property', { id: 1, key: 'focal', value: -150 });
  assert.equal(diverging.ok, true, diverging.error);
  assert.equal(board.parts[0].focal, -150);
  const far = await call('set_property', { id: 1, key: 'focal', value: 5000 });
  assert.match(far.error, /from 100 to 1000 mm/);
  const wrong = await call('set_property', { id: 1, key: 'reflectance', value: 50 });
  assert.match(wrong.error, /no property "reflectance".*Settable: focal/);
  assert.equal(board.parts[0].focal, -150);
});

test('remove_part removes an assembly or one component', async () => {
  const { board, call } = setup();
  await call('place_part', { entry_id: 'optic:mirror', x: 0, y: 0 });
  await call('place_part', { entry_id: 'optic:lens', x: 100, y: 0 });
  const whole = await call('remove_part', { id: 2 });
  assert.equal(whole.ok, true, whole.error);
  assert.deepEqual(
    board.parts.map((p) => p.id),
    [1],
  );
  const top = board.parts[0].cad.codes.length - 1;
  const part = await call('remove_part', { id: 1, component: top });
  assert.equal(part.ok, true, part.error);
  assert.equal(board.parts[0].type, 'hardware');
  assert.equal(board.parts[0].cad.codes.length, top);
});

test('read_design lists compact parts, the chief ray and readings', async () => {
  const { board, call } = setup();
  await call('place_part', { entry_id: 'optic:laser', x: -400, y: 0, angle: 0 });
  await call('place_part', { entry_id: 'optic:detector', x: 200, y: 0 });
  await call('place_part', { entry_id: 'PH40/M', x: 0, y: 100 });
  const applied = board.applied;
  const design = await call('read_design');
  assert.equal(design.ok, true, design.error);
  assert.equal(board.applied, applied, 'reading does not edit the board');
  assert.equal(design.count, 3);
  const [laser, detector, holder] = design.parts;
  assert.deepEqual(laser, {
    id: 1,
    type: 'laser',
    at: [-400, 0, 0],
    face: [-385, 0, 0],
    clear: 11,
    props: { wavelength: 632.8, power: 1, width: 10, axis: 0 },
  });
  assert.deepEqual(detector.at, [200, 0, 180]);
  assert.ok(detector.in_mW > 0, 'the beam reaches the detector');
  assert.equal('components' in detector, false, 'optics leave out their components');
  assert.deepEqual(holder, {
    id: 3,
    type: 'hardware',
    name: '40 mm post holder',
    at: [0, 100, 0],
    components: ['PH40/M'],
  });
  assert.deepEqual(design.chief_ray, ['-385,0->189,0 #2 1mW']);
  assert.deepEqual(design.readings, { detectors: [{ id: 2, label: 'D1', mW: 0.5 }] });
  assert.match(design.summary, /Read 3 assemblies · D1 0.5 mW/);
});

test('read_design marks a chief ray that stops at an optic', async () => {
  const { call } = setup();
  await call('place_part', { entry_id: 'optic:laser', x: -400, y: 0 });
  await call('place_part', { entry_id: 'optic:mirror', x: 0, y: 0, angle: 135 });
  const { chief_ray } = await call('read_design');
  assert.match(chief_ray.at(-1), /^-385,0->-\d+,0 #2 1mW STOP$/);
});

test('read_design sends only what changed since the last read', async () => {
  const { call, tools } = setup();
  await call('place_part', { entry_id: 'optic:laser', x: -400, y: 0, angle: 0 });
  await call('place_part', { entry_id: 'optic:mirror', x: 0, y: 0, angle: 135 });
  await call('place_part', { entry_id: 'optic:lens', x: -200, y: 0 });
  const first = await call('read_design');
  assert.equal(first.parts.length, 3);

  const again = await call('read_design');
  assert.deepEqual(again, {
    ok: true,
    summary: first.summary,
    diff: true,
    count: 3,
    unchanged: true,
  });

  await call('place_part', { entry_id: 'optic:detector', x: 0, y: 200, angle: -90 });
  await call('remove_part', { id: 3 });
  await call('rotate_part', { id: 2, angle: 180 });
  const diff = await call('read_design');
  assert.equal(diff.diff, true);
  assert.equal('parts' in diff, false);
  assert.deepEqual(
    diff.added.map((p) => [p.id, p.type]),
    [[4, 'detector']],
  );
  assert.deepEqual(
    diff.changed.map((p) => [p.id, p.at]),
    [[2, [0, 0, 180]]],
  );
  assert.deepEqual(diff.removed, [3]);
  assert.deepEqual(diff.chief_ray, ['-385,0->-16,0 #2 1mW', '-16,0->-385,0 #1 1mW']);
  assert.deepEqual(diff.readings.detectors, [{ id: 4, label: 'D1', mW: 0.5 }]);

  const full = await call('read_design', { full: true });
  assert.equal(full.diff, undefined);
  assert.deepEqual(full.parts[1].props, { tip: 0, tilt: 0, piston: 0 });
  assert.ok(full.parts.every((p) => Array.isArray(p.components)));

  tools.read_design.onTurnStart();
  const fresh = await call('read_design');
  assert.equal(fresh.parts.length, 3, 'after onTurnStart the next read is complete');
});

test('read_design falls back to a full read when most parts changed', async () => {
  const { call } = setup();
  for (const [x, y] of [
    [-400, -200],
    [-200, -200],
    [0, -200],
    [200, -200],
    [400, -200],
  ])
    await call('place_part', { entry_id: 'optic:lens', x, y });
  await call('read_design');
  for (const id of [1, 2, 3, 4, 5]) await call('move_part', { id, x: -500 + 200 * id, y: 200 });
  const design = await call('read_design');
  assert.equal(design.diff, undefined);
  assert.equal(design.parts.length, 5);
});

test('read_design keeps pending detectors and board totals compact', async () => {
  const { board, call } = setup();
  board.readings = async () => ({
    settled: false,
    detectors: [{ id: 2, label: 'D1', power_mW: null, detected_mW: 0.25 }],
    totals: { input_mW: 1, detected_mW: 0.25, absorbed_mW: 0, escaped_mW: 0.75 },
    warning: 'Wave field pending',
  });
  const { readings, summary } = await call('read_design');
  assert.deepEqual(readings, {
    detectors: [{ id: 2, label: 'D1', mW: null, ray_mW: 0.25 }],
    in_mW: 1,
    det_mW: 0.25,
    esc_mW: 0.75,
    settled: false,
    warning: 'Wave field pending',
  });
  assert.match(summary, /D1 …/);
});
