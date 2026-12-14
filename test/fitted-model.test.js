import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { makePart, restoreBoard } from '../src/bench/layout.js';
import { assemblyGroup } from '../src/bench/model.js';
import { prepareBenchModel, readBenchModel } from '../src/bench/models.js';
import { catalog } from '../src/mechanics/library.js';

function cadFile(code, min, max, bodies, triangles) {
  const header = JSON.stringify({ code, min, max, bodies, bores: [] }) + '\n';
  const data = Buffer.from(new Float32Array(triangles).buffer);
  return new Blob([gzipSync(Buffer.concat([Buffer.from(header), data]))]);
}

test('the ELL bracket and KBS reference board substitution are limited to standard mounts', async (t) => {
  const board = { min: [-152.4, -6.35, -152.4], max: [152.4, 6.35, 152.4] };
  const seat = { min: [110, 6.35, 0], max: [130, 15, 10] };
  const bare = [-10, -4, -3, 10, -4, -3, 0, 11, 3];
  const seats = [
    -152, 6.35, 152, 152, 6.35, 152, 0, 6.35, 0, 110, 6.35, 0, 130, 6.35, 0, 120, 15, 10,
  ];
  for (const [code, file, point] of [
    ['ELL10/M', cadFile('ELL10/M', [-10, -4, -3], [10, 11, 3], [], bare), [0, -4, 0]],
    ['KBS98', cadFile('KBS98', board.min, [152.4, 15, 152.4], [board, seat], seats), [0, -6.35, 0]],
  ]) {
    catalog.set(code, { file });
    t.after(() => catalog.delete(code));
    const model = await readBenchModel(code, { flat: true });
    prepareBenchModel(code, model);
    const models = new Map([[code, model]]);
    const part = (id, x, extra) =>
      makePart(id, 'hardware', x, 0, { cad: { codes: [code], ...extra } });
    const original = model.geometry.getAttribute('position').count;
    const supplied = assemblyGroup(part(1, 0), models).children[0].geometry;
    const count = supplied.getAttribute('position').count;
    if (code === 'KBS98') assert.equal(count, 3);
    else {
      assert.ok(count > original);
      assert.ok(Math.abs(supplied.boundingBox.min.y + 7.42032) < 1e-5);
    }
    const taps = [{ type: 'M6', axis: 1, side: -1, point }];
    const saved = [part(1, 0, { face: 0 }), part(2, 100, { taps })];
    const restored = restoreBoard(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(restored, saved);
    for (const p of restored)
      assert.equal(assemblyGroup(p, models).children[0].geometry, model.geometry);
    model.geometry.dispose();
  }
});
