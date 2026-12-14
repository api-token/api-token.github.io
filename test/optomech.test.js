import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { gzipSync } from 'node:zlib';

import { middleware } from '../tools/optomech.js';

const root = await mkdtemp(path.join(tmpdir(), 'optomech-'));
const models = path.join(root, 'models');
const bytes = gzipSync(Buffer.from('fake model'));
await mkdir(models);
await mkdir(path.join(models, 'DIR.optomech'));
await writeFile(path.join(models, 'LMR1%2FM.optomech'), bytes);
await writeFile(path.join(models, 'LMR1%2FM~2.optomech'), bytes);
await writeFile(path.join(models, 'NOTITLE.optomech'), bytes);
await writeFile(path.join(models, 'readme.txt'), 'x');
await writeFile(path.join(root, 'secret.optomech'), 'secret');
await symlink(path.join(root, 'secret.optomech'), path.join(models, 'LINK.optomech'));
await writeFile(
  path.join(root, 'catalog.jsonl'),
  JSON.stringify({ code: 'LMR1/M', title: 'Mirror Mount', path: [] }) + '\nnot json\n',
);

async function serve(dir) {
  const server = http.createServer((req, res) =>
    middleware(dir)(req, res, () => res.writeHead(418).end()),
  );
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://localhost:${server.address().port}`;
  return { base, close: () => new Promise((resolve) => server.close(resolve)) };
}

const { base, close } = await serve(models);
test.after(async () => {
  await close();
  await rm(root, { recursive: true });
});

test('catalog lists regular .optomech files with titles', async () => {
  const res = await fetch(base + '/__optomech/catalog');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await res.json(), [
    { code: 'LMR1/M', title: 'Mirror Mount' },
    { code: 'LMR1/M~2', title: 'Mirror Mount' },
    { code: 'NOTITLE', title: '' },
  ]);
});

test('model streams raw gzip bytes without Content-Encoding', async () => {
  const res = await fetch(base + '/__optomech/model?code=' + encodeURIComponent('LMR1/M~2'));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-encoding'), null);
  assert.equal(res.headers.get('content-type'), 'application/octet-stream');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);
});

test('model refuses anything outside the index', async () => {
  for (const code of ['LINK', 'DIR', 'secret', '../secret', '..%2Fsecret', 'readme.txt', '']) {
    const res = await fetch(base + '/__optomech/model?code=' + encodeURIComponent(code));
    assert.equal(res.status, 404, code);
  }
});

test('rejects cross-origin and non-localhost hosts', async () => {
  const cases = [
    { origin: 'http://localhost:1' },
    { origin: 'https://example.com' },
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
  ];
  for (const headers of cases) {
    const res = await fetch(base + '/__optomech/catalog', { headers });
    assert.equal(res.status, 403, JSON.stringify(headers));
  }
  const same = await fetch(base + '/__optomech/catalog', {
    headers: { origin: base, 'sec-fetch-site': 'same-origin' },
  });
  assert.equal(same.status, 200);
  const rebound = await new Promise((resolve) =>
    http.get(base + '/__optomech/catalog', { headers: { host: 'evil.test' } }, resolve),
  );
  rebound.resume();
  assert.equal(rebound.statusCode, 403);
});

test('rejects non-GET methods and passes other paths through', async () => {
  assert.equal((await fetch(base + '/__optomech/catalog', { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/other')).status, 418);
});

test('unconfigured directory returns an empty catalog', async () => {
  const empty = await serve('');
  try {
    assert.deepEqual(await (await fetch(empty.base + '/__optomech/catalog')).json(), []);
    assert.equal((await fetch(empty.base + '/__optomech/model?code=LMR1%2FM')).status, 404);
  } finally {
    await empty.close();
  }
});
