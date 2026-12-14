import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { decodeModel, faceBores } from '../src/mechanics/cad.js';
import { nexusGrid } from '../src/mechanics/nexus.js';

function fixture(pitch) {
  const imperial = pitch === 25.4;
  const width = 3 * pitch;
  const center = 1.5 * pitch;
  const info = {
    code: imperial ? 'B3660U' : 'B90150N',
    min: [0, 0, -width],
    max: [width, 60, 0],
    bodies: [
      { min: [0, 55, -width], max: [width, 60, 0] },
      { min: [center - 11, 32, -center - 7.75], max: [center + 11, 55, -center + 7.75] },
    ],
    bores: Array.from({ length: 9 }, (_, i) => {
      const x = ((i % 3) + 0.5) * pitch,
        z = -(Math.floor(i / 3) + 0.5) * pitch;
      return { body: 0, d: imperial ? 5.1054 : 5, a: [x, 55, z], b: [x, 60, z] };
    }),
  };
  const vertices = new Float32Array([
    [0, 60, 0, width, 60, 0, width, 60, -width],
    [0, 60, 0, 0, 60, -width, width, 60, -width],
    [center, 60, -center, center + 2, 55, -center, center, 55, -center],
    [0, 0, 0, 1, 0, 0, 1, 1, 0],
    [center, 32, -center, center - 2, 35, -center, center, 55, -center],
  ].flat());
  return { info, vertices };
}

const file = (info, vertices) =>
  new Blob([
    gzipSync(
      Buffer.concat([Buffer.from(JSON.stringify(info) + '\n'), Buffer.from(vertices.buffer)]),
    ),
  ]);

for (const pitch of [25, 25.4]) {
  test(
    'sealed grid preserves the bore coordinates and frame at ' + pitch + ' mm pitch',
    async () => {
      const { info, vertices } = fixture(pitch);
      const original = faceBores(info);
      assert.equal(original.length, 9);
      const model = await decodeModel(file(info, vertices), { flat: true });
      assert.deepEqual(faceBores(model.info), original);
      const pos = model.geometry.attributes.position;
      assert.equal(pos.count / 3, 17); // Four sides, two caps and the original frame triangle.
      assert.deepEqual(pos.array.slice(0, 9), vertices.slice(27, 36));
      assert.ok(!pos.array.includes(32));
      const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
      model.material.onBeforeCompile(shader);
      assert.deepEqual(shader.uniforms.tapGrid.value.toArray(), [pitch, info.bores[0].d / 2, 60]);
      const cached = await decodeModel(file({ ...info, proceduralGrid: true }, pos.array));
      assert.deepEqual(cached.geometry.attributes.position.array, pos.array);
      assert.ok(cached.material);
    },
  );
}

test('unrecognized, incomplete and displaced grids keep their CAD geometry', async () => {
  for (const edit of [
    (i) => (i.code = 'Other'),
    (i) => i.bores.pop(),
    (i) => i.bodies.pop(),
    (i) => i.bores[0].a[0]++,
    (i) => (i.bores[0] = i.bores[1]),
    (i) => (i.bores[0].d = 4),
  ]) {
    const { info, vertices } = fixture(25);
    edit(info);
    assert.equal(nexusGrid(info), undefined);
    const model = await decodeModel(file(info, vertices));
    assert.equal(model.material, undefined);
    assert.deepEqual(model.geometry.attributes.position.array, vertices);
  }
});
