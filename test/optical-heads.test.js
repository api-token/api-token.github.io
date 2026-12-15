import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Vector3 } from 'three';
import { makePart } from '../src/bench/layout.js';
import { inserts, kit, mounts, opticalLayout, stack } from '../src/bench/mounts.js';
import { createBoard, scale, tableHeight } from '../src/bench/model.js';
import { readBenchModel } from '../src/bench/models.js';
import { addOpticalHead, opticalReference } from '../src/bench/opticalHeads.js';

function part(type, overrides = {}) {
  return makePart(1, type, 0, 0, { cad: kit('LMR1/M'), ...overrides });
}

// Aim along the traced normal at an offset from the optical axis.
function fromFront(p, offset = 0) {
  const [{ x, y, height, angle }] = opticalLayout([p]);
  const a = (angle * Math.PI) / 180;
  const normal = new Vector3(Math.cos(a), 0, -Math.sin(a));
  const origin = new Vector3(x * scale, tableHeight + (height + offset) * scale, -y * scale);
  return new Raycaster(origin.addScaledVector(normal, 1), normal.negate());
}

test('legacy lens cell roles remain identifiable and pickable', async (t) => {
  const cell = await readBenchModel('LMR1/M');
  t.after(() => cell.geometry.dispose());
  const board = createBoard(new Group(), new Map([['LMR1/M', cell]]));
  const empty = part('hardware');
  board.update([empty], []);
  const bare = board.bounds(1, 2);
  const throughCenter = fromFront(part('lens'));
  assert.equal(board.pick(throughCenter), undefined);
  const signatures = new Set();
  for (const type of inserts) {
    const p = part(type);
    const before = structuredClone(p);
    board.update([p], []);
    assert.ok(opticalReference(p), type);
    assert.deepEqual(p, before);
    assert.deepEqual(
      board.pick(fromFront(p, type === 'iris' ? 10.5 : 0)),
      { id: 1, index: 2 },
      type,
    );
    const meshes = board.group.children.find((m) => m.userData.part === 1).children;
    signatures.add(JSON.stringify(meshes.map((m) => [m.geometry.id, m.material.id])));
    const finishes = meshes.map((m) => m.material);
    board.focus(1, 2);
    board.focus();
    meshes.forEach((m, i) => assert.equal(m.material, finishes[i]));
  }
  assert.equal(signatures.size, inserts.length);
  board.update([empty], []);
  assert.deepEqual(board.bounds(1, 2), bare);
  assert.equal(board.pick(throughCenter), undefined);
});

test('the lever and iris blades track the opening, including on a rotated smaller mount', () => {
  const board = createBoard(new Group(), new Map());
  const iris = part('iris', { cad: { ...kit('LMR05/M'), yaw: 17 }, angle: 45, opening: 8 });
  board.update([iris], []);
  const open = board.bounds(1, 2);
  assert.equal(board.pick(fromFront(iris, 3.9)), undefined);
  assert.equal(board.pick(fromFront(iris, 4.1)).index, 2);
  iris.opening = 0;
  board.update([iris], []);
  assert.equal(board.pick(fromFront(iris, 0.01)).index, 2);
  assert.notDeepEqual(board.bounds(1, 2), open);

  const { opening } = stack(iris.cad);
  iris.opening = opening / 2;
  board.update([iris], []);
  for (const r of [25, 31]) {
    assert.deepEqual(board.pick(fromFront(iris, (r * opening) / 22.9108)), {
      id: 1,
      index: 2,
      adjuster: 'opening',
    });
  }
  assert.deepEqual(board.pick(fromFront(iris, 4)), { id: 1, index: 2 });
});

function mirrorHead(settings) {
  const p = part('mirror', settings);
  const group = new Group();
  assert.equal(addOpticalHead(group, p, stack(p.cad)), true);
  group.updateMatrixWorld();
  return group;
}

test('installing a mirror fills the bore without replacing the aligned mount', () => {
  const cad = kit('KM100');
  const mirror = part('mirror', { cad, tip: 1, tilt: -2 });
  const empty = part('hardware', {
    cad: { ...cad, travel: [null, null, { tip: 1, tilt: -2 }] },
    angle: mirror.angle,
  });
  const board = createBoard(new Group(), new Map());
  const frame = () =>
    board.group.children
      .find((m) => m.userData.part === 1)
      .children.map((m) => [m.geometry.id, m.matrixWorld.toArray()]);
  board.update([empty], []);
  const before = frame();
  assert.ok(before.length);
  assert.equal(board.pick(fromFront(mirror)), undefined);
  board.update([mirror], []);
  assert.deepEqual(frame().slice(0, before.length), before);
  assert.deepEqual(board.pick(fromFront(mirror)), { id: 1, index: 2 });
});

test('each mirror knob turns and travels with its screw, leaving the other knob fixed', () => {
  const rest = mirrorHead();
  const board = createBoard(new Group(), new Map());
  board.update([part('mirror', { angle: 0 })], []);
  const { center } = stack(kit('LMR1/M'));
  for (const [axis, y, z, degrees] of [
    ['tip', center + 17, 18, 0.15],
    ['tilt', center - 16.5, -17, -0.15],
  ]) {
    const origin = new Vector3(-50 * scale, tableHeight + y * scale, z * scale);
    const pick = board.pick(new Raycaster(origin, new Vector3(1, 0, 0)));
    assert.deepEqual(pick, { id: 1, index: 2, adjuster: axis });
    const moved = mirrorHead({ [axis]: degrees });
    const rear = (dy) => new Raycaster(new Vector3(-50, y + dy, z), new Vector3(1, 0, 0));
    const cap = rear(0).intersectObject(rest)[0].object;
    assert.equal(cap.userData.adjuster, axis);
    const stripe = rear(5).intersectObject(rest)[0].object;
    assert.equal(stripe.userData.adjuster, axis);
    assert.ok(stripe.material.isMeshBasicMaterial);
    assert.ok(!rear(5).intersectObject(moved)[0].object.material.isMeshBasicMaterial);
    rest.children.forEach((mesh, i) => {
      const next = moved.children[i];
      assert.ok(mesh.isMesh && mesh.userData.optic && mesh.userData.index === 2);
      if (mesh.position.y === y && mesh.position.z === z && mesh.position.x < -10) {
        assert.equal(mesh.userData.adjuster, axis);
        assert.ok((next.position.x - mesh.position.x) * degrees < 0);
        assert.ok(next.quaternion.angleTo(mesh.quaternion) > 0.1);
      } else if (mesh.userData.adjuster) {
        assert.deepEqual(next.matrix, mesh.matrix);
      }
    });
  }
});

test('every mirror insert has both knobs and a reflecting face at the traced pose', () => {
  const up = new Vector3(0, 1, 0);
  const rad = Math.PI / 180;
  for (const code of Object.keys(mounts)) {
    // Skip parts that are optics themselves, like the DET36A2.
    const optic = mounts[code].head ?? 'mirror';
    if (!stack({ codes: [code] }).opening || mounts[code].kind === 'tube' || optic !== 'mirror')
      continue;
    const cad = { ...kit(code), yaw: 27 };
    const p = part('mirror', { cad, angle: 0, tip: 2, tilt: -3 });
    assert.equal(opticalReference(p), code.startsWith('LMR') ? 'KM100-E02' : 'BB1-E02');
    const head = mirrorHead(p);
    const handles = new Set(head.children.map((m) => m.userData.adjuster).filter(Boolean));
    assert.deepEqual(handles, new Set(['tip', 'tilt']), code);

    const [face] = opticalLayout([p]);
    const angle = (face.angle + face.tilt) * rad;
    const normal = new Vector3(Math.cos(face.tip * rad), Math.sin(face.tip * rad), 0);
    normal.applyAxisAngle(up, angle);
    const origin = new Vector3(face.x, face.height, -face.y)
      .add(new Vector3(0, 0, 1).applyAxisAngle(up, angle))
      .addScaledVector(normal, 50);
    const [hit] = new Raycaster(origin, normal.clone().negate()).intersectObject(head);
    assert.ok(Math.abs(hit.distance - 50) < 1e-6, code);
    const rendered = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    assert.ok(rendered.distanceTo(normal) < 1e-6, code);

    const { top } = stack(cad);
    if (top.part.faceOffset) {
      const post = new Raycaster(new Vector3(top.x, top.y - 1, top.z), up);
      assert.ok(Math.abs(post.intersectObject(head)[0].distance - 1) < 1e-6, code);
    }
  }
});

test('the mirror face pivots about the scaled L corner while the rear plate stays on its post', () => {
  const cad = { ...kit('LMR2/M'), yaw: 37 };
  const { center, opening, top } = stack(cad);
  const size = opening / 22.9108;
  const head = mirrorHead({ cad, tip: 3, tilt: -2 });
  const up = new Vector3(0, 1, 0);
  const rad = Math.PI / 180;
  const yaw = (v) => v.applyAxisAngle(up, cad.yaw * rad);
  const swing = (v) =>
    v.applyAxisAngle(new Vector3(0, 0, 1), 3 * rad).applyAxisAngle(up, -2 * rad);
  const pivot = new Vector3(-8 * size, 5.5 * size - top.part.center, 18 * size);
  const face = yaw(swing(pivot.clone().negate()).add(pivot));
  face.y += center;
  const [optic] = opticalLayout([part('mirror', { cad, angle: 0, tip: 3, tilt: -2 })]);
  assert.ok(face.distanceTo(new Vector3(optic.x, optic.height, -optic.y)) < 1e-6);
  const normal = yaw(swing(new Vector3(1, 0, 0)));
  function frontHit(z) {
    const origin = face.clone().add(yaw(swing(new Vector3(0, 0, z * size))));
    const front = new Raycaster(origin.addScaledVector(normal, 50), normal.clone().negate());
    return front.intersectObject(head)[0];
  }
  const hitNormal = (h) => h.face.normal.clone().transformDirection(h.object.matrixWorld);
  const hit = frontHit(1); // Avoid the shared vertex at the center of the disc.
  assert.ok(Math.abs(hit.distance - 50) < 1e-6);
  assert.ok(hitNormal(hit).distanceTo(normal) < 1e-6);
  const frame = frontHit(18);
  assert.notEqual(frame.object, hit.object);
  assert.ok(hitNormal(frame).distanceTo(normal) < 1e-6);

  const origin = yaw(new Vector3(-50, 0, 18).multiplyScalar(size));
  origin.y += center;
  const rear = new Raycaster(origin, yaw(new Vector3(1, 0, 0)));
  const fixed = rear.intersectObject(mirrorHead({ cad }))[0];
  assert.deepEqual(rear.intersectObject(head)[0].object.matrix, fixed.object.matrix);
});

test('optical surfaces follow sign and axis edits before the mechanical model loads', () => {
  const board = createBoard(new Group(), new Map());
  const lens = part('lens');
  const distance = (r) => fromFront(lens, r).intersectObject(board.group)[0].distance;
  board.update([lens], []);
  assert.ok(distance(0.5) < distance(10));
  lens.focal *= -1;
  board.update([lens], []);
  assert.ok(distance(0.5) > distance(10));

  for (const type of ['quarter', 'half', 'polarizer']) {
    const p = part(type, { axis: 0 });
    const marks = () =>
      board.group.children
        .find((m) => m.userData.part === 1)
        .children.filter((m) => m.material.isMeshBasicMaterial);
    board.update([p], []);
    assert.equal(marks().length, 2);
    assert.ok(marks().every((m) => Math.abs(m.position.z) > 12));
    const axis = { id: 1, index: 2, adjuster: 'axis' };
    assert.deepEqual(board.pick(fromFront(p, 13.5)), axis);
    assert.deepEqual(board.pick(fromFront(p, 12)), axis);
    p.axis = 90;
    board.update([p], []);
    assert.ok(marks().every((m) => Math.abs(m.position.z) < 1e-6));
    assert.deepEqual(board.pick(fromFront(p, 13.5)), axis);
    assert.ok(marks().every((m) => m.userData.adjuster === 'axis'));
  }
});

test('a detector on a turning stage faces the incoming ray and stays selectable as the top component', () => {
  const p = part('detector', {
    cad: {
      codes: ['DTS25/M', 'RP01/M', ...kit('LMR1/M').codes],
      travel: [{ z: 5 }, { yaw: 90 }, null, null, null],
      yaw: -15,
    },
    angle: 90,
  });
  const board = createBoard(new Group(), new Map());
  board.update([p], []);
  const ray = fromFront(p);
  assert.deepEqual(board.pick(ray), { id: 1, index: 4 });
  const [sensor] = ray.intersectObject(board.group);
  assert.ok(Math.abs(sensor.distance - 1) < 0.1 * scale);
});
