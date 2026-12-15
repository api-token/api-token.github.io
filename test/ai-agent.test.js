import assert from 'node:assert/strict';
import test from 'node:test';

import { MAX_ROUNDS, instructions, runTurn } from '../src/bench/ai/agent.js';

const user = (text) => ({ type: 'message', role: 'user', content: [{ type: 'input_text', text }] });
const message = (text) => ({
  type: 'message',
  role: 'assistant',
  content: [{ type: 'output_text', text }],
});
let calls = 0;
const fn = (name, args) => ({
  type: 'function_call',
  call_id: 'call_' + ++calls,
  name,
  arguments: typeof args === 'string' ? args : JSON.stringify(args),
});

// Plays one scripted response per request and records each request.
function scripted(responses) {
  const requests = [];
  return {
    requests,
    async *stream(request) {
      requests.push({ ...request, input: structuredClone(request.input) });
      const script = responses[Math.min(requests.length, responses.length) - 1];
      if (script instanceof Error) throw script;
      for (const item of script) {
        if (item.type === 'message') yield { type: 'text', delta: item.content[0].text };
        yield { type: 'item', item };
      }
    },
  };
}

function board() {
  let layout = [];
  const tools = {
    add_part: {
      description: 'Adds a part.',
      parameters: { type: 'object', properties: { x: { type: 'number' } } },
      mutates: true,
      async run({ x }) {
        layout = [...layout, { x }];
        return { ok: true, summary: 'Added a part at ' + x };
      },
    },
    look: {
      description: 'Reads the board.',
      parameters: { type: 'object', properties: {} },
      mutates: false,
      async run() {
        return { ok: true, summary: 'Read', parts: layout.length };
      },
    },
  };
  return { tools, snapshot: () => JSON.stringify(layout), layout: () => layout };
}

const outputs = (history) =>
  history
    .filter((i) => i.type === 'function_call_output')
    .map((i) => ({ call_id: i.call_id, ...JSON.parse(i.output) }));

test('tool calls run in order and their outputs go back to the model', async () => {
  const { tools, snapshot } = board();
  const first = [fn('add_part', { x: 25 }), fn('look', {})];
  const provider = scripted([first, [message('Built it.')]]);
  const history = [user('Build something')];
  const events = [];
  const result = await runTurn({
    provider,
    model: 'test-model',
    tools,
    history,
    snapshot,
    onEvent: (e) => events.push(e),
  });
  assert.deepEqual(result, { status: 'done' });
  assert.equal(provider.requests.length, 2);
  const [request, followUp] = provider.requests;
  assert.equal(request.model, 'test-model');
  assert.equal(request.instructions, instructions);
  assert.deepEqual(
    request.tools.map((t) => [t.type, t.name]),
    [
      ['function', 'add_part'],
      ['function', 'look'],
    ],
  );
  assert.deepEqual(
    followUp.input.map((i) => i.type),
    ['message', 'function_call', 'function_call', 'function_call_output', 'function_call_output'],
  );
  assert.deepEqual(
    outputs(history).map((o) => [o.call_id, o.summary]),
    [
      [first[0].call_id, 'Added a part at 25'],
      [first[1].call_id, 'Read'],
    ],
  );
  const tools_ = events.filter((e) => e.type === 'tool');
  assert.equal(tools_[0].before, '[]', 'a board change carries the layout before it');
  assert.equal('before' in tools_[1], false, 'a read carries no snapshot');
  assert.equal(
    events
      .filter((e) => e.type === 'text')
      .map((e) => e.delta)
      .join(''),
    'Built it.',
  );
  assert.equal(history.at(-1).content[0].text, 'Built it.');
});

test('bad arguments and unknown tools answer with an error instead of throwing', async () => {
  const { tools, snapshot, layout } = board();
  const bad = fn('add_part', '{"x": 25');
  const unknown = fn('teleport', {});
  const provider = scripted([[bad, unknown], [message('Sorry.')]]);
  const history = [user('Go')];
  const result = await runTurn({ provider, model: 'm', tools, history, snapshot });
  assert.equal(result.status, 'done');
  const [badOut, unknownOut] = outputs(history);
  assert.equal(badOut.ok, false);
  assert.match(badOut.error, /not valid JSON/);
  assert.equal(unknownOut.ok, false);
  assert.match(unknownOut.error, /Unknown tool teleport. Available: add_part, look/);
  assert.equal(layout().length, 0);
});

test('the loop stops after the round cap', async () => {
  const { tools, snapshot } = board();
  const provider = scripted([[fn('look', {})]]);
  provider.stream = ((stream) =>
    async function* (request) {
      // A fresh call id each round, like a real model.
      for await (const event of stream(request))
        yield event.type === 'item' ? { ...event, item: fn('look', {}) } : event;
    })(provider.stream);
  const history = [user('Loop')];
  const result = await runTurn({ provider, model: 'm', tools, history, snapshot });
  assert.equal(result.status, 'limit');
  assert.equal(provider.requests.length, MAX_ROUNDS);
  assert.equal(outputs(history).length, MAX_ROUNDS);
});

test('stopping answers pending calls and resolves cleanly', async () => {
  const { tools, snapshot, layout } = board();
  const controller = new AbortController();
  tools.look.run = async () => {
    controller.abort();
    return { ok: true, summary: 'Read' };
  };
  const provider = scripted([[fn('look', {}), fn('add_part', { x: 50 })], [message('never')]]);
  const history = [user('Stop me')];
  const result = await runTurn({
    provider,
    model: 'm',
    tools,
    history,
    snapshot,
    signal: controller.signal,
  });
  assert.deepEqual(result, { status: 'stopped' });
  assert.equal(provider.requests.length, 1);
  assert.equal(layout().length, 0, 'the call after the stop did not run');
  const [read, skipped] = outputs(history);
  assert.equal(read.ok, true);
  assert.deepEqual([skipped.ok, skipped.error], [false, 'Stopped by the user.']);
});

test('a provider failure resolves with its message', async () => {
  const { tools, snapshot } = board();
  const provider = scripted([new Error('OpenAI rejected this API key (401).')]);
  const history = [user('Hi')];
  const result = await runTurn({ provider, model: 'm', tools, history, snapshot });
  assert.deepEqual(result, { status: 'error', error: 'OpenAI rejected this API key (401).' });
  assert.deepEqual(history, [user('Hi')]);
});
