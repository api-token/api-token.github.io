import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { readBenchModel } from '../src/bench/models.js';
import { mounts } from '../src/bench/mounts.js';
import { board, place, detach, parts, starter, fastener } from '../src/mechanics/joints.js';
import { customPart, datum, decodeModel, faceBores } from '../src/mechanics/cad.js';
import { gzipSync } from 'node:zlib';

test('a mismatched CAD tap hides only its subtree, leaving the other board post visible', async (t) => {
  // The room material creates a canvas texture when the board module loads.
  const context = { createImageData: () => ({ data: { set() {} } }), putImageData() {} };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => delete globalThis.document);
  const { createBoard } = await import('../src/bench/model.js');
  const tap = {
    type: '8-32', axis: 1, side: -1, point: [0, 0, 0],
    exit: { type: '1/4-20', axis: 1, side: 1, point: [0, 20, 0] },
  };
  const cad = {
    codes: ['MB4', 'TR2', 'FMP1', 'TR2', 'TR2', 'KM100'],
    parents: [0, 1, 2, 0, 3],
    ports: [0, 0, 0, 23, 0],
    taps: [null, null, tap, null, null, null],
  };
  const models = new Map();
  for (const code of new Set(cad.codes)) models.set(code, await readBenchModel(code));
  const board = createBoard(new Group(), models);
  board.update([{ id: 1, x: 0, y: 0, angle: 0, cad }], []);
  const assembly = board.group.children.find((child) => child.userData.part === 1);
  assert.deepEqual(assembly.children.map((mesh) => mesh.position.x), [0, -63.5, 63.5]);
  for (const model of models.values()) model.geometry.dispose();
});

test('ER and SR cage bores clear their rods at the faces and inside the plate', async () => {
  for (const [code, radius] of [['CP02/M', 3], ['SP06/M', 2]]) {
    const { geometry } = await readBenchModel(code);
    const { position } = geometry.attributes;
    const { holes, depth } = mounts[code].cage;
    for (const hole of holes) {
      const sections = new Set();
      // The illustration's bore axis is Z before the mount turns onto the bench.
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i) - hole.z;
        const y = position.getY(i) - hole.y;
        const r = Math.hypot(x, y);
        if (r > radius + 0.5) continue;
        assert.ok(r >= radius, code + ' bore radius ' + r);
        // A straight triangle edge can clip the rod even if its endpoints clear it.
        const j = i % 3 === 2 ? i - 2 : i + 1;
        const midX = (x + position.getX(j) - hole.z) / 2;
        const midY = (y + position.getY(j) - hole.y) / 2;
        assert.ok(Math.hypot(midX, midY) >= radius, code + ' bore edge');
        const z = position.getZ(i);
        sections.add(Math.abs(z) < depth / 2 - 0.1 ? 0 : Math.sign(z));
      }
      assert.deepEqual(sections, new Set([-1, 0, 1]), code);
    }
    geometry.dispose();
  }
});

test('the two boards expose only their 24 threaded holes on their respective pitches', () => {
  for (const [code, pitch, type] of [
    [board, 25, 'M6'],
    ['MB4', 25.4, '1/4-20'],
  ]) {
    const { sockets } = parts[code];
    assert.equal(sockets.length, 24);
    assert.equal(new Set(sockets.map((s) => s.x + ':' + s.z)).size, 24);
    assert.ok(sockets.every((s) => s.type === type));
    assert.equal(sockets[5].x - sockets[0].x, pitch * 5);
    assert.ok(Math.abs(sockets[18].z - sockets[0].z - pitch * 3) < 1e-9);
  }
});

test('a compatible holder accepts either post, the board and the mount require the exact thread', () => {
  const output = (code) => parts[code].sockets[0];
  assert.equal(fastener(output(board), parts.PH2), null);
  assert.equal(fastener(output('MB4'), parts['PH20/M']), null);
  assert.equal(fastener(output('PH20/M'), parts.TR2), 'Thumbscrew');
  assert.equal(fastener(output('PH2'), parts['TR30/M']), 'Thumbscrew');
  assert.equal(fastener(output('TR2'), parts['LMR1/M']), null);
  assert.equal(fastener(output('TR30/M'), parts.LMR1), null);
  assert.equal(fastener(output('TR2'), parts.LMR1), 'Included 8-32 stud');
  assert.equal(fastener(output('MS1/M'), parts['LMR1/M']), 'M4 × 10 setscrew');
  assert.equal(fastener(parts['MS1/M'].sockets[5], parts['LMR1/M']), null);
});

test('post insertion changes seat height and is bounded by the holder and post', () => {
  const stack = starter.slice(0, 4);
  assert.equal(place(stack).at(-1).y, 30 + 50 - 18);
  for (const depth of [9, 24, NaN])
    assert.throws(() => place([...stack.slice(0, 2), { ...stack[2], depth }]), /insertion/);
  assert.throws(() => place([...stack.slice(0, 2), { ...stack[2], code: 'TR20/M', depth: 18 }]), /insertion/);
});

test('the stage bottom tap and top pattern rotate about the measured bottom datum', () => {
  const base = [
    starter[0],
    { code: 'TR30/M', parent: 0, port: 14 },
    { code: 'MS1/M', parent: 1, port: 0, angle: 90 },
  ];
  const mount = place([...base, { code: 'LMR1/M', parent: 2, port: 4 }]).at(-1);
  assert.equal(mount.y, 45.24);
  assert.ok(Math.abs(mount.x - (-12.5 + 6.2484 + 0.13663)) < 1e-6);
  assert.ok(Math.abs(mount.z - (12.5 - 6.2484 + 0.07243)) < 1e-6);
});

test('occupied seats, interference and disconnected branches are rejected', () => {
  assert.throws(() => place([...starter, starter[1]]), /occupied/);
  assert.throws(() => place([...starter, { code: 'PH40/M', parent: 0, port: 16 }]), /Too close/);
  assert.throws(() => place([...starter, { code: 'TR30/M', parent: 50, port: 0 }]), /match/);
  const remaining = detach(starter, 1);
  assert.deepEqual(
    remaining.map((n) => n.code),
    [board, 'TR30/M', 'MS1/M'],
  );
  assert.equal(remaining.at(-1).parent, 1);
  assert.equal(place(remaining).at(-1).y, 30);
});

const info = {
  code: 'Fixture',
  bodies: [{ min: [-5, 0, -15], max: [5, 10, 15] }],
  min: [-5, 0, -15],
  max: [5, 10, 15],
  bores: [
    { a: [-5, 2, 3], b: [5, 2, 3], d: 3.3 },
    { a: [0, 6, 3], b: [5, 6, 3], d: 5.1054 },
    { a: [-4, 0, 3], b: [-4, 1, 3], d: 4 },
    { a: [2, 0, 0], b: [2, 10, 0], d: 6.6 },
    { a: [0, 2, 0], b: [0, 9, 1], d: 4 },
  ],
};
test('candidate classification excludes short, oblique, clearance and buried ends', () => {
  const options = faceBores(info);
  assert.deepEqual(
    options.map((x) => [x.type, x.side]),
    [
      ['M4', -1],
      ['M4', 1],
      ['1/4-20', 1],
    ],
  );
  assert.throws(() => customPart(info, options[0], options[1]), /separate/);
  const part = customPart(info, options[0], options[2]);
  assert.equal(part.base, 'M4');
  assert.equal(part.sockets[0].type, '1/4-20');
  assert.ok(Math.abs(part.sockets[0].y - 10) < 1e-8);
});
test('CAD datums include the chamfer allowance and reject missing bottom geometry', () => {
  const bore = { a: [-9.51556, -13.61543, 1.76047], b: [-9.51556, -7.51943, 1.76047], d: 3.3 };
  const part = parts['LMR1/M'];
  assert.deepEqual(datum(part, { min: [0, -13.86943, 0], bores: [bore] }), [-9.51556, -13.86943, 1.76047]);
  assert.throws(() => datum(part, { min: [0, -13.86943, 0], bores: [] }), /mounting face/);
});
test('model importer checks triangle length, coordinates and metadata', async () => {
  const file = (points, data = info) =>
    new Blob([
      gzipSync(
        Buffer.concat([
          Buffer.from(JSON.stringify(data) + '\n'),
          Buffer.from(new Float32Array(points).buffer),
        ]),
      ),
    ]);
  const model = await decodeModel(file([0, 0, 0, 1, 0, 0, 0, 1, 0]));
  assert.equal(model.geometry.attributes.position.count, 3);
  await assert.rejects(decodeModel(file([1, 2, 3])), /mesh/);
  await assert.rejects(decodeModel(file([0, 0, 0, 1, 0, 0, 0, NaN, 0])), /coordinates/);
  await assert.rejects(decodeModel(file(Array(9), {})), /dimensions/);
});

test('a 6.35 mm cylinder on a metric adapter is not a ¼-20 connection', () => {
  const adapter = { ...info, thread: 'Metric', bores: [{ a: [0, 0, 0], b: [0, 10, 0], d: 6.35 }] };
  assert.equal(faceBores(adapter).length, 0);
  assert.deepEqual(
    faceBores({ ...adapter, thread: 'Imperial' }).map((c) => c.type),
    ['1/4-20', '1/4-20'],
  );
});

test('flat CAD meshes stream an unaligned header and reject unsafe decompressed lengths', async () => {
  const points = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const bytes = gzipSync(Buffer.concat([Buffer.from(JSON.stringify(info) + '\n'), Buffer.from(points.buffer)]));
  const model = await decodeModel(new Blob([bytes]), { flat: true });
  assert.deepEqual(model.geometry.attributes.position.array, points);
  assert.equal(model.geometry.attributes.normal, undefined);
  bytes.writeUInt32LE(300 * 1024 * 1024, bytes.length - 4);
  await assert.rejects(decodeModel(new Blob([bytes]), { flat: true }), /limit/);
  await assert.rejects(decodeModel(new Blob(['bad'])), /Invalid CAD file/);
});
