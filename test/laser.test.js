import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Vector3 } from 'three';
import {
  catalogPart,
  examples,
  makePart,
  mountedExample,
  mountedOptic,
  restoreBoard,
  validLayout,
} from '../src/bench/layout.js';
import {
  attach,
  deckBounds,
  detachTop,
  opticalLayout,
  splitComponent,
  stack,
  validMount,
} from '../src/bench/mounts.js';
import { createBoard, scale, tableHeight } from '../src/bench/model.js';
import { readBenchModel } from '../src/bench/models.js';
import { trace } from '../src/physics.js';

function render(board, layout) {
  const result = trace(opticalLayout(layout), deckBounds);
  board.update(layout, result.segments);
  return result;
}

test('each example has a selectable laser and goes dark without it', async (t) => {
  const models = new Map();
  for (const code of ['PH40/M', 'TR30/M', 'CPS635R']) {
    const model = await readBenchModel(code);
    models.set(code, model);
    t.after(() => model.geometry.dispose());
  }
  const board = createBoard(new Group(), models);
  for (const name of Object.keys(examples)) {
    const layout = restoreBoard(mountedExample(name));
    const laser = layout.find((p) => p.type === 'laser');
    assert.ok(laser, name);
    const { segments } = render(board, layout);
    assert.ok(segments.length, name);
    const ray = new Raycaster(
      new Vector3((laser.x - 40) * scale, tableHeight + 1, -laser.y * scale),
      new Vector3(0, -1, 0),
    );
    const { id, index } = board.pick(ray);
    assert.deepEqual([id, index], [laser.id, laser.cad.codes.length - 1], name);
    const rest = layout.filter((p) => p !== laser);
    const dark = render(board, rest);
    assert.deepEqual(dark.segments, [], name);
    assert.ok(
      [...dark.readings.values()].every((p) => p.detected === 0),
      name,
    );
    assert.equal(board.pick(ray), undefined, name);
  }
});

test('tipping a mounted mirror redraws the rising beam and separates interferometer arms', () => {
  const board = createBoard(new Group(), new Map());
  const layout = mountedExample('Mach–Zehnder');
  layout.find((p) => p.type === 'phase').phase = 0;
  const mirror = layout.find((p) => p.type === 'mirror');
  const detector = layout.find((p) => p.type === 'detector');
  const power = () => render(board, layout).readings.get(detector.id).detected;
  assert.ok(Math.abs(power() - 1) < 1e-8);
  mirror.tip = 0.25;
  assert.ok(Math.abs(power() - 0.5) < 1e-8);
  const rays = board.group.children.find((child) => child.isLineSegments);
  const positions = rays.geometry.attributes.position;
  assert.ok(positions.array.every(Number.isFinite));
  let rise = 0;
  for (let i = 0; i < positions.count; i += 2)
    rise = Math.max(rise, positions.getY(i + 1) - positions.getY(i));
  assert.ok(rise > 1);
  mirror.tip = 0;
  assert.ok(Math.abs(power() - 1) < 1e-8);
});

const part = (id, code) => catalogPart(id, { codes: [code] });
function post(id = 1) {
  const holder = { ...part(id, 'PH40/M'), x: 100, y: -50 };
  return attach(attach(holder, part(0, 'TR30/M')), part(0, 'LMR1/M'));
}

test('a lone CPS635R snaps into an AD11F on a post and becomes the laser', () => {
  const source = part(2, 'CPS635R');
  assert.equal(source.type, 'laser');
  assert.equal(source.width, 11);
  assert.equal(attach(post(), source), null);
  const adapter = attach(post(), part(0, 'AD11F'));
  assert.equal(adapter.type, 'hardware');
  const laser = attach(adapter, source);
  assert.equal(laser.type, 'laser');
  assert.deepEqual(
    [laser.id, laser.x, laser.y, laser.cad.codes],
    [1, 100, -50, ['PH40/M', 'TR30/M', 'LMR1/M', 'AD11F', 'CPS635R']],
  );
  assert.ok(validLayout([laser]));
  assert.deepEqual(restoreBoard(JSON.parse(JSON.stringify([laser]))), [laser]);
  const { center, opening, top } = stack(laser.cad);
  assert.equal(opening, 11);
  assert.equal(center, stack(post().cad).center);
  // The output face sits flush with the front of the AD11F.
  const [beam] = opticalLayout([laser]);
  assert.ok(Math.abs(beam.x - 100 - 5.08 - 2.413 - 7.493) < 1e-9);
  assert.equal(top.insertion.label, 'Tube offset (mm)');
  assert.equal(attach(laser, part(0, 'CPS635R')), null);
  assert.equal(validLayout([{ ...laser, type: 'hardware' }]), false);
  assert.equal(validLayout([{ ...laser, cad: { ...laser.cad, yaw: 1 } }]), false);
});

test('removing the CPS635R keeps its post and mount, and turns off the beam', () => {
  const board = createBoard(new Group(), new Map());
  const laser = mountedOptic(makePart(1, 'laser', 0, 0));
  const top = laser.cad.codes.length - 1;
  const { remaining, parentIndex } = splitComponent(laser, top);
  assert.equal(remaining.type, 'hardware');
  assert.deepEqual(remaining.cad, detachTop(laser.cad));
  assert.deepEqual(remaining.cad.codes, ['PH40/M', 'TR30/M', 'LMR1/M', 'AD11F']);
  assert.equal(parentIndex, 3);
  assert.ok(validLayout([remaining]));
  const adapter = splitComponent(laser, 3).remaining;
  assert.deepEqual(adapter.cad.codes, ['PH40/M', 'TR30/M', 'LMR1/M']);
  assert.ok(validLayout([adapter]));
  // The emptied mount takes the laser back.
  assert.deepEqual(attach(remaining, part(0, 'CPS635R')).cad, laser.cad);

  const bounds = () => board.bounds(1, top);
  render(board, [remaining]);
  assert.ok(bounds().isEmpty());
  assert.ok(render(board, [laser]).segments.length);
  const window = bounds();
  assert.ok(!window.isEmpty());
  laser.power = 0;
  assert.deepEqual(render(board, [laser]).segments, []);
  assert.deepEqual(bounds(), window);
  render(board, [remaining]);
  assert.ok(bounds().isEmpty());
});

test('the beam starts at the output window after stage travel and rotation, even before CAD loads', () => {
  const board = createBoard(new Group(), new Map());
  const stage = (code) => makePart(1, 'hardware', 0, 0, { cad: { codes: [code] } });
  const base = attach(stage('DTS25/M'), stage('RP01/M'));
  const source = attach(base, mountedOptic(makePart(2, 'laser', 0, 0)));
  source.angle = -45;
  // Clock the LMR1/M on its post.
  source.cad.turns = [0, 0, 0, 15, 0, 0];
  source.cad.travel = [{ z: 5 }, { yaw: 90 }, null, null, null, null, null];
  assert.ok(validMount(source));
  const { segments } = render(board, [source]);
  const center = segments[Math.floor(segments.length / 2)];
  const origin = new Vector3(
    center.x1 * scale,
    tableHeight + center.height * scale,
    -center.y1 * scale,
  );
  const direction = new Vector3(center.x2 - center.x1, 0, center.y1 - center.y2).normalize();
  const ray = new Raycaster(origin.clone().addScaledVector(direction, 1), direction.negate());
  const hit = ray.intersectObject(board.group).find((h) => h.object.isMesh);
  assert.equal(hit.object.userData.index, 6);
  assert.ok(hit.point.distanceTo(origin) < 1e-7);
});
