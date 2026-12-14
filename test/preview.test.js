import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { catalog, readModel } from '../src/mechanics/library.js';

const code = 'Fixture/M';
const info = { code, min: [0, 0, 0], max: [1, 1, 0], bodies: [], bores: [] };
const mesh = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
const file = new Blob([
  gzipSync(Buffer.concat([Buffer.from(JSON.stringify(info) + '\n'), Buffer.from(mesh.buffer)])),
]);

test('a folder model skipped for its preview size can still be opened explicitly', async () => {
  catalog.set(code, { file });
  assert.equal(await readModel(code, { maxBytes: file.size - 1 }), null);
  const model = await readModel(code, { flat: true });
  assert.equal(model.info.code, code);
  assert.deepEqual(model.geometry.attributes.position.array, mesh);
  model.geometry.dispose();
});

test('a cancelled folder preview stops before attempting to parse the mesh', async () => {
  catalog.set(code, { file: new Blob(['invalid']) });
  await assert.rejects(readModel(code, { signal: AbortSignal.abort() }), { name: 'AbortError' });
});

test('oversized catalog previews cancel the stream before reading the body', async (t) => {
  catalog.set(code, {});
  const response = new Response(file, { headers: { 'Content-Length': String(file.size) } });
  const cancel = t.mock.method(response.body, 'cancel');
  const blob = t.mock.method(response, 'blob');
  t.mock.method(globalThis, 'fetch', async () => response);
  assert.equal(await readModel(code, { maxBytes: file.size - 1 }), null);
  assert.equal(cancel.mock.callCount(), 1);
  assert.equal(blob.mock.callCount(), 0);
});
