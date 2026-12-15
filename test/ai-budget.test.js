import assert from 'node:assert/strict';
import test from 'node:test';

import { instructions, runTurn, toolSpecs } from '../src/bench/ai/agent.js';
import { createDesignTools } from '../src/bench/ai/tools.js';
import { catalogPart, limits, mountedExample, validLayout } from '../src/bench/layout.js';
import { benchCatalog } from '../src/bench/models.js';
import {
  attach,
  attachDroppingSupport,
  forBoard,
  kit,
  looseMount,
  opticalLayout,
} from '../src/bench/mounts.js';
import { findParts, partEntries } from '../src/bench/partCatalog.js';
import { trace } from '../src/physics.js';

function estimateTokens(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  let tokens = 0;
  for (const part of text?.match(/[A-Za-z]+|\d+|[^\sA-Za-z0-9]+/g) ?? [])
    tokens += Math.ceil(part.length / (/^[A-Za-z]/.test(part) ? 5 : /^\d/.test(part) ? 3 : 2));
  return tokens;
}

function bigCatalog() {
  const raw = new Map(benchCatalog());
  for (let i = 0; raw.size < 1450; i++)
    raw.set(`TH${1000 + i}/M`, {
      title: `Metric optical component TH${1000 + i}/M, M6 tapped base, Ø1" compatible`,
      category: ['posts', 'mounts', 'stages', 'adapters'][i % 4],
    });
  const entries = partEntries(raw);
  const byId = new Map(entries.map((e) => [e.id, e]));
  const hardware = (code) => catalogPart(0, { codes: [code] });
  return {
    size: entries.length,
    find: (query, limit) => findParts(entries, query).results.slice(0, limit),
    entry: (id) => byId.get(id),
    template(entry) {
      if (entry.kind === 'optic') return structuredClone(entry.part);
      const cad = entry.kind === 'kit' ? kit(entry.code) : forBoard(hardware(entry.code).cad);
      return catalogPart(0, looseMount(cad));
    },
    fitFor(entry, base, index) {
      if (entry.kind === 'hardware') {
        const child = hardware(entry.code);
        child.cad = looseMount(child.cad);
        return attach(base, child, undefined, index) ?? null;
      }
      const { part } = entry;
      const child = entry.kind === 'kit' ? { ...part, cad: looseMount(part.cad) } : part;
      return attachDroppingSupport(base, child, undefined, index);
    },
  };
}

function rayBoard(initial) {
  let parts = structuredClone(initial);
  return {
    layout: () => parts,
    apply(next) {
      if (!validLayout(next)) return false;
      parts = next;
      return true;
    },
    async readings() {
      const optics = opticalLayout(parts);
      const { readings, absorbed, escaped } = trace(optics, limits);
      const mW = (v) => Number(v.toFixed(4));
      const detectors = optics
        .filter((p) => p.type === 'detector')
        .map((p, i) => ({
          id: p.id,
          label: 'D' + (i + 1),
          power_mW: mW(readings.get(p.id).detected),
          incident_mW: mW(readings.get(p.id).incident),
          detected_mW: mW(readings.get(p.id).detected),
        }));
      const lasers = optics.filter((p) => p.type === 'laser');
      return {
        settled: true,
        detectors,
        totals: {
          input_mW: mW(lasers.reduce((sum, p) => sum + p.power, 0)),
          detected_mW: mW(detectors.reduce((sum, d) => sum + d.detected_mW, 0)),
          absorbed_mW: mW(absorbed),
          escaped_mW: mW(escaped),
        },
        warning: '',
      };
    },
  };
}

let calls = 0;
const call = (name, args = {}) => ({
  type: 'function_call',
  call_id: 'call_' + String(++calls).padStart(24, '0'),
  name,
  arguments: JSON.stringify(args),
});
const say = (role, text) => ({
  type: 'message',
  role,
  content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }],
});
const reasoning = () => ({
  type: 'reasoning',
  summary: [],
  encrypted_content: 'gAAAAB' + 'A'.repeat(1600),
});

async function session({ layout = [], prompts, thinking = false }) {
  const catalog = bigCatalog();
  assert.ok(catalog.size >= 1450);
  const board = rayBoard(layout);
  const tools = createDesignTools({ board, catalog });
  const history = [];
  const requests = [];
  const outputs = [];
  for (const { text, rounds } of prompts) {
    history.push(say('user', text));
    const turnRequests = [];
    let round = 0;
    const provider = {
      async *stream(request) {
        const sent = { ...request, input: structuredClone(request.input) };
        requests.push(sent);
        turnRequests.push(sent);
        if (thinking) yield { type: 'item', item: reasoning() };
        for (const item of rounds[round++]) yield { type: 'item', item };
      },
    };
    const result = await runTurn({
      provider,
      model: 'gpt-5',
      tools,
      history,
      snapshot: () => JSON.stringify(board.layout()),
      onEvent: (event) => event.type === 'tool' && outputs.push(event),
    });
    assert.deepEqual(result, { status: 'done' });
    assert.equal(round, rounds.length);
    for (let i = 1; i < turnRequests.length; i++) {
      const before = turnRequests[i - 1].input;
      assert.deepEqual(turnRequests[i].input.slice(0, before.length), before, 'prefix is stable');
    }
  }
  const errors = outputs.filter((e) => !e.result.ok).map((e) => e.result.error);
  assert.deepEqual(errors, [], 'every scripted call succeeds');
  const sizes = requests.map(
    (r) => estimateTokens(r.instructions) + estimateTokens(r.tools) + estimateTokens(r.input),
  );
  return { requests, sizes, total: sizes.reduce((a, b) => a + b, 0) };
}

const build = [
  {
    text: 'Split a laser 50:50 onto two detectors, with a mirror turning the reflected arm.',
    rounds: [
      [
        call('read_design'),
        call('search_parts', { query: 'laser' }),
        call('search_parts', { query: 'beam splitter' }),
        call('search_parts', { query: 'mirror' }),
        call('search_parts', { query: 'detector' }),
      ],
      [
        call('place_part', { entry_id: 'optic:laser', x: -450, y: -100, angle: 0 }),
        call('place_part', { entry_id: 'optic:splitter', x: -150, y: -100, angle: -45 }),
        call('place_part', { entry_id: 'optic:mirror', x: -150, y: 125, angle: -45 }),
        call('place_part', { entry_id: 'optic:detector', x: 400, y: -100, angle: 180 }),
        call('place_part', { entry_id: 'optic:detector', x: 400, y: 125, angle: 180 }),
      ],
      [call('read_design')],
      [call('move_part', { id: 3, x: -150, y: 150 }), call('move_part', { id: 5, x: 400, y: 150 })],
      [call('read_design')],
      [say('assistant', 'Built it. D1 and D2 each read 0.5 mW.')],
    ],
  },
  {
    text: 'Add a 250 mm lens in the transmitted arm and a polarizer in the reflected arm.',
    rounds: [
      [
        call('read_design'),
        call('search_parts', { query: 'lens' }),
        call('search_parts', { query: 'polarizer' }),
      ],
      [
        call('place_part', { entry_id: 'optic:lens', x: 150, y: -100, properties: { focal: 250 } }),
        call('place_part', { entry_id: 'optic:polarizer', x: 100, y: 150 }),
      ],
      [call('read_design')],
      [call('set_property', { id: 7, key: 'axis', value: 0 })],
      [call('read_design')],
      [say('assistant', 'Added the lens and polarizer. D1 reads 0.5 mW and D2 0.25 mW.')],
    ],
  },
];

const machZehnder = [
  {
    text: 'Set the phase shifter to 180 degrees and tell me what the detectors read.',
    rounds: [
      [call('read_design')],
      [call('set_property', { id: 4, key: 'phase', value: 180 })],
      [call('read_design')],
      [say('assistant', 'The phase shifter is at 180°. D1 reads 0.5 mW and D2 0.5 mW.')],
    ],
  },
  {
    text: 'Make the second splitter 70:30 and put a 300 mm lens in front of D1.',
    rounds: [
      [call('read_design'), call('search_parts', { query: 'lens' })],
      [
        call('set_property', { id: 6, key: 'reflectance', value: 70 }),
        call('place_part', { entry_id: 'optic:lens', x: 325, y: 75, properties: { focal: 300 } }),
      ],
      [call('read_design')],
      [say('assistant', 'Done. D1 and D2 now read the 70:30 split.')],
    ],
  },
];

const machZehnderBoard = mountedExample('Mach–Zehnder');
const MAX_PREFIX_CHARS = 4300;
const MAX_PREFIX_TOKENS = 1450;
const sessions = [
  ['an empty board build', [], build, { maxTotalTokens: 42000, maxRequestTokens: 4800 }],
  ['a Mach–Zehnder change', machZehnderBoard, machZehnder, { maxTotalTokens: 21500, maxRequestTokens: 3900 }],
];

test('the static prefix is small and carries no catalog data', () => {
  const catalog = bigCatalog();
  const tools = createDesignTools({ board: rayBoard([]), catalog });
  const prefix = instructions + JSON.stringify(toolSpecs(tools));
  assert.ok(prefix.length <= MAX_PREFIX_CHARS, `${prefix.length} chars`);
  assert.ok(estimateTokens(instructions) + estimateTokens(toolSpecs(tools)) <= MAX_PREFIX_TOKENS);
  for (const code of ['KM100', 'TR30/M', 'PH40/M', 'CPS635R', 'TH1000/M']) {
    assert.ok(catalog.entry(code));
    assert.equal(prefix.includes(code), false, code);
  }
});

test('search_parts answers from a 1,450-part catalog in a few hundred characters', async () => {
  const tools = createDesignTools({ board: rayBoard([]), catalog: bigCatalog() });
  const found = await tools.search_parts.run({ query: 'mirror' });
  assert.equal(found.results.length, 5);
  assert.equal(found.more, true);
  for (const match of found.results)
    assert.deepEqual(Object.keys(match), ['id', 'name', 'purpose', 'mount']);
  assert.ok(JSON.stringify(found).length <= 900);
  const most = await tools.search_parts.run({ query: 'post', limit: 100 });
  assert.equal(most.results.length, 10);
});

test('read_design on a Mach–Zehnder fits in 1,500 characters and a change in 750', async () => {
  const board = rayBoard(machZehnderBoard);
  const tools = createDesignTools({ board, catalog: bigCatalog() });
  const first = await tools.read_design.run({});
  assert.equal(first.parts.length, 8);
  assert.ok(JSON.stringify(first).length <= 1500, JSON.stringify(first).length);
  await tools.set_property.run({ id: 4, key: 'phase', value: 180 });
  const change = await tools.read_design.run({});
  assert.equal(change.diff, true);
  assert.deepEqual(
    change.changed.map((p) => p.id),
    [4, 7, 8],
    'the phase shifter, and both detectors as the fringe moves',
  );
  assert.deepEqual(change.changed[0].props, { phase: 180 });
  assert.ok(JSON.stringify(change).length <= 750, JSON.stringify(change).length);
});

for (const [name, layout, prompts, budget] of sessions)
  for (const thinking of [false, true])
    test(`two prompts on ${name}${thinking ? ' with reasoning' : ''} stay in budget`, async () => {
      const { requests, sizes, total } = await session({ layout, prompts, thinking });
      const extra = thinking ? estimateTokens(reasoning()) : 0;
      const rounds = prompts.map((p) => p.rounds.length);
      const carried = rounds.reduce((sum, n) => sum + (n * (n - 1)) / 2, 0);
      assert.ok(total <= budget.maxTotalTokens + extra * carried, `${total} tokens in total`);
      const largest = Math.max(...rounds) - 1;
      assert.ok(Math.max(...sizes) <= budget.maxRequestTokens + extra * largest, `${Math.max(...sizes)}`);
      const nextTurn = requests[rounds[0]].input;
      assert.equal(nextTurn.filter((i) => i.type === 'reasoning').length, 0);
      assert.equal(nextTurn.filter((i) => i.type.startsWith('function_call')).length, 0);
    });
