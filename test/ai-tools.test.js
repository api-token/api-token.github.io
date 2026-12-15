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

test('search_parts returns entry ids the other tools accept', async () => {
  const { call } = setup();
  const found = await call('search_parts', { query: 'mirror', limit: 3 });
  assert.equal(found.ok, true);
  assert.ok(found.results.length <= 3);
  const mirror = found.results.find((r) => r.id === 'optic:mirror');
  assert.deepEqual(Object.keys(mirror).sort(), [
    'category',
    'description',
    'id',
    'kind',
    'name',
    'sku',
  ]);
  assert.equal(mirror.kind, 'optic');
});

test('place_part bolts an entry to a free hole and reports it', async () => {
  const { board, call } = setup();
  const placed = await call('place_part', { entry_id: 'optic:mirror', x: -250, y: 75 });
  assert.equal(placed.ok, true, placed.error);
  assert.equal(placed.summary, 'Placed Mounted mirror #1 at (−250, 75) mm, 180°');
  assert.deepEqual(
    board.parts.map(({ id, type, x, y }) => [id, type, x, y]),
    [[1, 'mirror', -250, 75]],
  );
  const turned = await call('place_part', { entry_id: 'optic:laser', x: -450, y: 75, angle: 90 });
  assert.equal(turned.ok, true, turned.error);
  assert.equal(board.parts[1].id, 2);
  assert.equal(board.parts[1].angle, 90);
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
  assert.deepEqual([board.parts[0].x, board.parts[0].y], [-100, 50]);
  const blocked = await call('move_part', { id: 1, x: 100, y: 0 });
  assert.match(blocked.error, /overlaps #2/);

  const turned = await call('rotate_part', { id: 1, angle: 135 });
  assert.equal(turned.ok, true, turned.error);
  assert.equal(board.parts[0].angle, 135);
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

test('read_design lists parts, the chief ray and readings', async () => {
  const { board, call } = setup();
  await call('place_part', { entry_id: 'optic:laser', x: -400, y: 0, angle: 0 });
  await call('place_part', { entry_id: 'optic:detector', x: 200, y: 0 });
  const applied = board.applied;
  const design = await call('read_design');
  assert.equal(design.ok, true, design.error);
  assert.equal(board.applied, applied, 'reading does not edit the board');
  assert.deepEqual(design.board.holes_x, [-575, 600]);
  assert.equal(design.board.max_assemblies, 48);
  const [laser, detector] = design.parts;
  assert.equal(laser.type, 'laser');
  assert.ok(laser.properties.power > 0);
  assert.ok(Array.isArray(detector.components));
  assert.ok(detector.incident_mW > 0, 'the beam reaches the detector');
  assert.equal(detector.optic.normal, 180);
  assert.deepEqual(design.chief_ray.at(-1).ends, '#2');
  assert.equal(design.chief_ray[0].from[1], laser.optic.y);
  assert.deepEqual(design.readings.detectors, [{ id: 2, label: 'D1', power_mW: 0.5 }]);
  assert.match(design.summary, /Read 2 assemblies · D1 0.5 mW/);
});

test('read_design marks a chief ray that stops at an optic', async () => {
  const { call } = setup();
  await call('place_part', { entry_id: 'optic:laser', x: -400, y: 0 });
  await call('place_part', { entry_id: 'optic:mirror', x: 0, y: 0, angle: 135 });
  const { chief_ray } = await call('read_design');
  const last = chief_ray.at(-1);
  assert.equal(last.ends, '#2');
  assert.equal(last.stops, true);
});
