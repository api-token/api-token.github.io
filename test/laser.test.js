import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Vector3 } from 'three';
import {
  examples,
  makePart,
  mountedExample,
  mountLaser,
  restoreBoard,
} from '../src/bench/layout.js';
import { attach, deckBounds, opticalLayout } from '../src/bench/mounts.js';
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
  for (const code of mountLaser(makePart(1, 'laser', 0, 0)).cad.codes) {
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
    assert.deepEqual(board.pick(ray), { id: laser.id, index: laser.cad.codes.length - 1 }, name);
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

test('changing the optical function on the same mount adds and removes the barrel', () => {
  const board = createBoard(new Group(), new Map());
  const laser = mountLaser(makePart(1, 'laser', 0, 0));
  const empty = makePart(1, 'hardware', 0, 0, { cad: laser.cad });
  const bounds = () => board.bounds(1, 2);
  render(board, [empty]);
  assert.ok(bounds().isEmpty());
  assert.ok(render(board, [laser]).segments.length);
  const body = bounds();
  assert.ok(!body.isEmpty());
  laser.power = 0;
  assert.deepEqual(render(board, [laser]).segments, []);
  assert.deepEqual(bounds(), body);
  render(board, [empty]);
  assert.ok(bounds().isEmpty());
});

test('the beam starts at the output window after stage travel and rotation, even before CAD loads', () => {
  const board = createBoard(new Group(), new Map());
  const stage = (code) => makePart(1, 'hardware', 0, 0, { cad: { codes: [code] } });
  const base = attach(stage('DTS25/M'), stage('RP01/M'));
  const source = attach(base, mountLaser(makePart(2, 'laser', 0, 0)));
  source.angle = -45;
  source.cad.yaw = 15;
  source.cad.travel = [{ z: 5 }, { yaw: 90 }, null, null, null];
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
  assert.equal(hit.object.userData.index, 4);
  assert.ok(hit.point.distanceTo(origin) < 1e-7);
});
