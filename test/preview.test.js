import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { catalog, connectLibrary, library, readModel } from '../src/mechanics/library.js';
import { benchCatalog, previewRotation } from '../src/bench/models.js';

test('CAD previews apply stage tilts and keep illustrations in their mounting frame', () => {
  const rotation = (code, illustrated = false) => previewRotation({ info: { code }, illustrated });
  assert.deepEqual(rotation('DT25'), [90, 0, 0]);
  assert.deepEqual(rotation('PT1-Z7'), [180, 0, 0]);
  assert.deepEqual(rotation('DT12'), [89.762587, 10.986181, -33.634885]);
  assert.deepEqual(rotation('KM100'), [-90, 0, 0]);
  assert.equal(rotation('DT25', true), undefined);
});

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

function setupLibrary(t) {
  const picker = {};
  globalThis.document = { getElementById: (id) => (id === 'localCad' ? picker : null) };
  catalog.clear();
  t.after(() => {
    catalog.clear();
    delete globalThis.document;
  });
  return picker;
}

const hosted = {
  code,
  category: 'mounts',
  title: 'Example fixture',
  bytes: file.size,
  url: 'Fixture%252FM.optomech',
};

test('the public catalog adds parts and loads an escaped model URL only when needed', async (t) => {
  setupLibrary(t);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(url);
    return requests.length === 1 ? Response.json([hosted]) : new Response(file);
  });
  await connectLibrary();
  assert.equal(benchCatalog().get(code).title, hosted.title);
  assert.equal(await readModel(code, { maxBytes: file.size - 1 }), null);
  assert.deepEqual(requests, ['https://models.apitoken.dev/v1/catalog.json']);
  const model = await readModel(code);
  assert.equal(requests[1], 'https://models.apitoken.dev/v1/Fixture%252FM.optomech');
  assert.equal(model.info.code, code);
  model.geometry.dispose();
});

test('a folder selected during catalog loading wins without a second refresh', async (t) => {
  const picker = setupLibrary(t);
  t.mock.method(globalThis, 'fetch', async () => Response.json([hosted]));
  const changed = t.mock.fn();
  library.addEventListener('change', changed);
  t.after(() => library.removeEventListener('change', changed));
  const loading = connectLibrary();
  picker.files = [{ name: 'Local%2FM.optomech' }];
  picker.onchange();
  await loading;
  assert.deepEqual([...catalog.keys()], ['Local/M']);
  assert.equal(changed.mock.callCount(), 1);
});

test('an invalid hosted catalog leaves all built-in illustrations available', async (t) => {
  setupLibrary(t);
  const builtIn = benchCatalog();
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json([hosted, { code: 'Other', url: 'https://example.org/Other.optomech' }]),
  );
  await connectLibrary();
  assert.deepEqual(benchCatalog(), builtIn);
});
