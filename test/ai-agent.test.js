import assert from 'node:assert/strict';
import test from 'node:test';

import { MAX_ROUNDS, compactHistory, instructions, runTurn } from '../src/bench/ai/agent.js';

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

const reasoning = () => ({
  type: 'reasoning',
  summary: [],
  encrypted_content: 'gAAAA' + 'x'.repeat(400),
});
const output = (call, result) => ({
  type: 'function_call_output',
  call_id: call.call_id,
  output: JSON.stringify(result),
});
function pastTurn(text) {
  const search = fn('search_parts', { query: text });
  const place = fn('place_part', { entry_id: 'optic:' + text, x: 0, y: 0 });
  return [
    user('Add a ' + text),
    reasoning(),
    search,
    output(search, {
      ok: true,
      summary: `Found 2 parts for “${text}”`,
      results: [
        { id: 'optic:' + text, name: 'Mounted ' + text, purpose: 'x', mount: 'optic' },
        { id: 'KM100', name: 'Kinematic mirror mount', purpose: 'y', mount: 'attach' },
      ],
    }),
    reasoning(),
    place,
    output(place, { ok: false, error: '(0, 0) overlaps #1. ' + 'Choose a free hole. '.repeat(20) }),
    message('Added a ' + text + '.'),
  ];
}

test('compactHistory keeps the current turn verbatim and folds finished turns', () => {
  const current = [user('Now add a lens'), reasoning(), fn('read_design', {})];
  current.push(output(current[2], { ok: true, summary: 'Read 1 assembly', parts: [] }));
  const past = ['mirror', 'laser', 'detector'].flatMap(pastTurn);
  const history = [...past, ...current];
  const input = compactHistory(history);

  assert.deepEqual(input.slice(-current.length), current, 'the current turn is untouched');
  const folded = input.slice(0, -current.length);
  assert.equal(folded.filter((i) => i.type === 'reasoning').length, 0);
  assert.equal(folded.filter((i) => i.type.startsWith('function_call')).length, 0);
  assert.deepEqual(
    folded.map((i) => [i.role, i.content[0].text.split('\n')[0]]),
    [
      ['user', 'Add a mirror'],
      ['assistant', 'Added a mirror.'],
      ['user', 'Add a laser'],
      ['developer', 'Tool results:'],
      ['assistant', 'Added a laser.'],
      ['user', 'Add a detector'],
      ['developer', 'Tool results:'],
      ['assistant', 'Added a detector.'],
    ],
    'the oldest turn keeps only its messages',
  );
  const [, search, place] = folded[6].content[0].text.split('\n');
  assert.equal(search, 'search_parts: Found 2 parts for “detector”: optic:detector, KM100');
  assert.match(place, /^place_part failed: \(0, 0\) overlaps #1\./);
  assert.ok(place.length < 190, 'long errors are clipped');
});

test('compactHistory preserves order when an assistant message sits between tool calls', () => {
  const first = fn('read_design', {});
  const second = fn('move_part', { id: 1, x: 0, y: 0 });
  const history = [
    user('Fix alignment'),
    first,
    output(first, { ok: true, summary: 'Read 1 assembly' }),
    message('Shifting the mirror now.'),
    second,
    output(second, { ok: true, summary: 'Moved Mirror #1 to (0, 0) mm' }),
    message('Aligned.'),
    user('Next'),
  ];
  const input = compactHistory(history);
  assert.deepEqual(
    input.map((i) => [i.role, i.content[0].text]),
    [
      ['user', 'Fix alignment'],
      ['developer', 'Tool results:\nread_design: Read 1 assembly'],
      ['assistant', 'Shifting the mirror now.'],
      ['developer', 'Tool results:\nmove_part: Moved Mirror #1 to (0, 0) mm'],
      ['assistant', 'Aligned.'],
      ['user', 'Next'],
    ],
  );
});

test('compactHistory caps a runaway tool output in the current turn', () => {
  const call = fn('read_design', {});
  const history = [user('Hi'), call, output(call, { ok: true, summary: 'x'.repeat(20000) })];
  const [, , capped] = compactHistory(history);
  assert.equal(capped.output.length, 12001);
  assert.equal(history[2].output.length > 20000, true, 'history itself keeps the full output');
});

test('each request in a turn extends the previous one, so the prompt cache hits', async () => {
  const { tools, snapshot } = board();
  const provider = scripted([
    [reasoning(), fn('look', {})],
    [reasoning(), fn('add_part', { x: 25 }), fn('add_part', { x: 50 })],
    [reasoning(), fn('look', {})],
    [message('Done.')],
  ]);
  const history = [...pastTurn('mirror'), user('Build more')];
  await runTurn({ provider, model: 'm', tools, history, snapshot });
  assert.equal(provider.requests.length, 4);
  for (let i = 1; i < provider.requests.length; i++) {
    const before = provider.requests[i - 1].input;
    assert.deepEqual(provider.requests[i].input.slice(0, before.length), before);
  }
  assert.equal(provider.requests[0].input[1].role, 'developer');
});

test('a turn notifies tools with onTurnStart before streaming', async () => {
  const { tools, snapshot } = board();
  let starts = 0;
  tools.look.onTurnStart = () => starts++;
  const provider = scripted([[message('Hi.')]]);
  await runTurn({ provider, model: 'm', tools, history: [user('Hello')], snapshot });
  assert.equal(starts, 1);
});

test('usage events reach onEvent and add up over the turn', async () => {
  const { tools, snapshot } = board();
  const usage = (input, cached) => ({
    type: 'usage',
    usage: { input, cached, output: 40, reasoning: 10, total: input + 40 },
  });
  const provider = scripted([[fn('look', {})], [message('Done.')]]);
  const stream = provider.stream;
  provider.stream = async function* (request) {
    yield* stream(request);
    yield provider.requests.length === 1 ? usage(1500, 0) : usage(1700, 1408);
  };
  const events = [];
  const result = await runTurn({
    provider,
    model: 'm',
    tools,
    history: [user('Go')],
    snapshot,
    onEvent: (e) => events.push(e),
  });
  assert.deepEqual(result, {
    status: 'done',
    usage: { requests: 2, input: 3200, cached: 1408, output: 80, reasoning: 20, total: 3280 },
  });
  assert.equal(events.filter((e) => e.type === 'usage').length, 2);
});
