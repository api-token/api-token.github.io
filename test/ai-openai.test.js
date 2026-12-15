import assert from 'node:assert/strict';
import test from 'node:test';

import { createOpenAIProvider, parseSSE, responseEvents } from '../src/bench/ai/openai.js';

const encoder = new TextEncoder();
// Split the text at awkward places, as a network would.
function stream(text, size = 7) {
  const bytes = encoder.encode(text);
  return new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
      controller.close();
    },
  });
}
const sse = (events) =>
  events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const collect = async (iterable) => {
  const out = [];
  for await (const value of iterable) out.push(value);
  return out;
};

const call = {
  type: 'function_call',
  id: 'fc_1',
  call_id: 'call_1',
  name: 'read_design',
  arguments: '{}',
  status: 'completed',
};
const canned = sse([
  { type: 'response.created', response: { id: 'resp_1' } },
  { type: 'response.output_text.delta', delta: 'Hello ' },
  { type: 'response.output_text.delta', delta: 'bench' },
  {
    type: 'response.output_item.done',
    item: {
      type: 'message',
      id: 'msg_1',
      status: 'completed',
      role: 'assistant',
      content: [{ type: 'output_text', text: 'Hello bench', annotations: [] }],
    },
  },
  { type: 'response.output_item.done', item: call },
  { type: 'response.completed', response: { id: 'resp_1' } },
]);

test('parseSSE handles split chunks, CRLF, comments and multi-line data', async () => {
  const text =
    ': keep-alive\r\nevent: a\r\ndata: one\r\ndata: two\r\n\r\ndata: {"x":1}\n\ndata: tail';
  assert.deepEqual(await collect(parseSSE(stream(text, 3))), [
    { event: 'a', data: 'one\ntwo' },
    { event: 'message', data: '{"x":1}' },
    { event: 'message', data: 'tail' },
  ]);
});

test('responseEvents yields text deltas and finished items', async () => {
  const events = await collect(responseEvents(stream(canned)));
  assert.deepEqual(
    events.map((e) => e.type),
    ['text', 'text', 'item', 'item'],
  );
  assert.equal(events[0].delta + events[1].delta, 'Hello bench');
  assert.deepEqual(events[3].item, call);
});

test('responseEvents reports token usage when the response completes', async () => {
  const usage = {
    input_tokens: 2400,
    input_tokens_details: { cached_tokens: 1920 },
    output_tokens: 180,
    output_tokens_details: { reasoning_tokens: 64 },
    total_tokens: 2580,
  };
  const body = sse([{ type: 'response.completed', response: { id: 'resp_1', usage } }]);
  const [event] = await collect(responseEvents(stream(body)));
  assert.deepEqual(event, {
    type: 'usage',
    usage: { input: 2400, cached: 1920, output: 180, reasoning: 64, total: 2580 },
  });
});

test('responseEvents throws readable errors for error and failed events', async () => {
  const error = sse([{ type: 'error', code: 'server_error', message: 'Something broke' }]);
  await assert.rejects(collect(responseEvents(stream(error))), /OpenAI error: Something broke/);
  const failed = sse([
    { type: 'response.failed', response: { error: { message: 'Model overloaded' } } },
  ]);
  await assert.rejects(collect(responseEvents(stream(failed))), /failed: Model overloaded/);
});

function fakeStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map,
  };
}
function fakeFetch(routes) {
  const requests = [];
  const fetch = async (url, init) => {
    requests.push({ url, init, body: init.body && JSON.parse(init.body) });
    const route = routes[new URL(url).pathname];
    return route(init);
  };
  return { fetch, requests };
}
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const modelList = () =>
  json(200, {
    data: [
      'gpt-5',
      'gpt-5-mini',
      'gpt-4o',
      'whisper-1',
      'gpt-image-1',
      'text-embedding-3-small',
      'o3',
    ].map((id) => ({ id })),
  });

test('signing in checks the key, keeps it locally and lists usable models', async () => {
  const storage = fakeStorage();
  const { fetch, requests } = fakeFetch({ '/v1/models': modelList });
  const provider = createOpenAIProvider({ fetch, storage });
  assert.equal(provider.account().signedIn, false);
  await provider.signIn('  sk-test-abcd  ');
  assert.equal(requests[0].init.headers.Authorization, 'Bearer sk-test-abcd');
  assert.deepEqual(provider.account(), { signedIn: true, label: 'OpenAI key …abcd' });
  assert.equal(storage.map.get('observatory:ai:openai:key'), 'sk-test-abcd');
  assert.deepEqual(await provider.models(), ['gpt-5', 'gpt-4o', 'gpt-5-mini', 'o3']);
  provider.chooseModel('o3');
  assert.equal((await provider.models())[0], 'o3');
  provider.signOut();
  assert.equal(provider.account().signedIn, false);
  assert.equal(storage.map.has('observatory:ai:openai:key'), false);
});

test('a rejected key or rate limit becomes a readable error', async () => {
  const unauthorized = fakeFetch({
    '/v1/models': () => json(401, { error: { message: 'Incorrect API key provided' } }),
  });
  const provider = createOpenAIProvider({ fetch: unauthorized.fetch, storage: fakeStorage() });
  await assert.rejects(provider.signIn('sk-bad'), /rejected this API key \(401\)/);
  assert.equal(provider.account().signedIn, false);

  const limited = fakeFetch({
    '/v1/responses': () => json(429, { error: { message: 'You exceeded your current quota' } }),
  });
  const busy = createOpenAIProvider({
    fetch: limited.fetch,
    storage: fakeStorage({ 'observatory:ai:openai:key': 'sk-x' }),
  });
  const request = { model: 'gpt-5', instructions: '', input: [], tools: [] };
  await assert.rejects(collect(busy.stream(request)), /\(429\).*exceeded your current quota/);

  const offline = createOpenAIProvider({
    fetch: async () => {
      throw new TypeError('Failed to fetch');
    },
    storage: fakeStorage({ 'observatory:ai:openai:key': 'sk-x' }),
  });
  await assert.rejects(collect(offline.stream(request)), /Could not reach api.openai.com/);
});

test('stream posts a stateless streaming request and yields its events', async () => {
  const { fetch, requests } = fakeFetch({
    '/v1/responses': () =>
      new Response(stream(canned), { headers: { 'Content-Type': 'text/event-stream' } }),
  });
  const provider = createOpenAIProvider({
    fetch,
    storage: fakeStorage({ 'observatory:ai:openai:key': 'sk-x' }),
  });
  const tools = [{ type: 'function', name: 'read_design', parameters: { type: 'object' } }];
  const input = [
    { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Hi' }] },
    { ...call },
    { type: 'function_call_output', call_id: 'call_1', output: '{"ok":true}' },
  ];
  const events = await collect(
    provider.stream({ model: 'gpt-5', instructions: 'Be brief.', input, tools }),
  );
  assert.equal(events.length, 4);
  const { body, init } = requests[0];
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, 'Bearer sk-x');
  assert.equal(body.stream, true);
  assert.equal(body.store, false);
  assert.deepEqual(body.include, ['reasoning.encrypted_content']);
  assert.deepEqual(body.tools, tools);
  assert.equal(body.instructions, 'Be brief.');
  assert.deepEqual(body.input[1], {
    type: 'function_call',
    call_id: 'call_1',
    name: 'read_design',
    arguments: '{}',
  });
});

test('every request of a session shares one prompt cache key until sign out', async () => {
  const { fetch, requests } = fakeFetch({
    '/v1/models': modelList,
    '/v1/responses': () =>
      new Response(stream(canned), { headers: { 'Content-Type': 'text/event-stream' } }),
  });
  const provider = createOpenAIProvider({ fetch, storage: fakeStorage() });
  await provider.signIn('sk-one');
  const request = { model: 'gpt-5', instructions: '', input: [], tools: [] };
  await collect(provider.stream(request));
  await collect(provider.stream(request));
  provider.signOut();
  await provider.signIn('sk-two');
  await collect(provider.stream(request));
  const keys = requests
    .filter((r) => r.url.endsWith('/responses'))
    .map((r) => r.body.prompt_cache_key);
  assert.equal(keys.length, 3);
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[1], keys[2]);
  assert.ok(keys.every((key) => typeof key === 'string' && key.length > 0 && key.length <= 64));
});

test('broken storage does not stop the provider', async () => {
  const storage = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('denied');
    },
    removeItem() {
      throw new Error('denied');
    },
  };
  const { fetch } = fakeFetch({ '/v1/models': modelList });
  const provider = createOpenAIProvider({ fetch, storage });
  assert.equal(provider.account().signedIn, false);
  await provider.signIn('sk-memory');
  assert.equal(provider.account().signedIn, true);
  provider.chooseModel('o3');
  provider.signOut();
});
