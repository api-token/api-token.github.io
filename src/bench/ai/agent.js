import { limits, pitch } from '../layout.js';

/**
 * A model provider. `input` and streamed items use the OpenAI Responses API
 * item format (message, function_call, function_call_output, reasoning). The
 * ChatGPT/Codex backend speaks the same format, so a subscription provider
 * can implement this interface unchanged.
 *
 * @typedef {object} Provider
 * @property {string} id
 * @property {string} label
 * @property {() => {signedIn: boolean, label: string}} account
 * @property {(credential: string) => Promise<void>} signIn Rejects with a readable Error.
 * @property {() => void} signOut
 * @property {() => Promise<string[]>} models Model ids, the default first.
 * @property {(model: string) => void} [chooseModel] Remembers the user's choice.
 * @property {(request: {
 *   model: string,
 *   instructions: string,
 *   input: object[],
 *   tools: object[],
 *   signal?: AbortSignal,
 * }) => AsyncIterable<
 *   {type: 'text', delta: string} | {type: 'item', item: object} | {type: 'usage', usage: Usage}
 * >} stream
 *   Yields text deltas as they arrive, each output item once it is complete, and
 *   the request's token usage at the end.
 *   Throws a readable Error on failure, or the AbortError when signal aborts.
 */

/**
 * @typedef {{input: number, cached: number, output: number, reasoning: number, total: number}} Usage
 */

export const MAX_ROUNDS = 30;
export const BEAM_HEIGHT = 65.1;
const MAX_OUTPUT_CHARS = 12000;
const RECENT_TURNS = 2;
const x = [pitch - limits.x, limits.x].join(' to ');
const y = [pitch - limits.y, limits.y].join(' to ');

export const instructions = `You build optical layouts on a virtual breadboard with tools.
- +x is right, +y is up. Parts bolt to holes on a ${pitch} mm grid: x ${x}, y ${y}, at most 48.
- Angles are whole degrees counterclockwise from +x and set the optic normal. A laser emits along its normal; mirrors and detectors face the incoming beam. A mirror normal bisects the reversed incoming and the outgoing beam: a beam going +y turns to +x off a mirror at -45°. A splitter at -45° splits a beam going +x into +x and +y. A detector at 180° faces a beam going +x.
- Beams run level at the laser height (${BEAM_HEIGHT} mm unless h differs) and act only inside an optic’s clear aperture.
- A face can sit off its base hole: a mirror face is about 16 mm ahead of its post. Align beams to face [x, y, normal], not to at [x, y, angle].
Work: read_design, search_parts, build, then read_design and follow chief_ray. Batch independent calls. Never say a design works until the detector readings show the expected power. On a tool error, follow its advice. Keep the user's parts unless asked.
Reply briefly in plain text without Markdown: what you built and what the readings show.`;

export const toolSpecs = (tools) =>
  Object.entries(tools).map(([name, tool]) => ({
    type: 'function',
    name,
    description: tool.description,
    parameters: tool.parameters,
    strict: false,
  }));

async function run(tools, call) {
  if (!Object.hasOwn(tools, call.name))
    return {
      ok: false,
      error: `Unknown tool ${call.name}. Available: ${Object.keys(tools).join(', ')}.`,
    };
  let args;
  try {
    args = call.arguments ? JSON.parse(call.arguments) : {};
  } catch (error) {
    return { ok: false, error: `Arguments were not valid JSON (${error.message}).` };
  }
  if (!args || typeof args !== 'object' || Array.isArray(args))
    return { ok: false, error: 'Arguments must be a JSON object.' };
  try {
    return await tools[call.name].run(args);
  } catch (error) {
    return { ok: false, error: 'The tool failed: ' + (error?.message ?? String(error)) };
  }
}

const isUser = (item) => item.type === 'message' && item.role === 'user';

function logLine(name, output) {
  let result;
  try {
    result = JSON.parse(output);
  } catch {
    result = { ok: false, error: String(output) };
  }
  if (result?.ok === false) return `${name} failed: ${String(result.error ?? '').slice(0, 160)}`;
  const ids = Array.isArray(result?.results) && ': ' + result.results.map((r) => r.id).join(', ');
  return `${name}: ${result?.summary ?? 'done'}${ids || ''}`;
}

/**
 * The input a request sends for history. The current turn goes verbatim, so
 * each round extends the last request and hits the prompt cache. Completed
 * turns keep their messages and lose their reasoning. In the last
 * RECENT_TURNS, the tool calls fold into one note of one line per call.
 */
export function compactHistory(history) {
  const starts = history.flatMap((item, i) => (isUser(item) ? [i] : []));
  const current = starts.at(-1) ?? 0;
  const recent = starts.at(-1 - RECENT_TURNS) ?? 0;
  const names = new Map();
  const input = [];
  let note = null;
  history.forEach((item, i) => {
    if (i >= current) {
      input.push(
        item.type === 'function_call_output' && item.output.length > MAX_OUTPUT_CHARS
          ? { ...item, output: item.output.slice(0, MAX_OUTPUT_CHARS) + '…' }
          : item,
      );
    } else if (item.type === 'message') {
      note = null;
      input.push(item);
    } else if (i >= recent && item.type === 'function_call') {
      names.set(item.call_id, item.name);
    } else if (i >= recent && item.type === 'function_call_output') {
      if (!note) {
        note = { type: 'input_text', text: 'Tool results:' };
        input.push({ type: 'message', role: 'developer', content: [note] });
      }
      note.text += '\n' + logLine(names.get(item.call_id), item.output);
    }
  });
  return input;
}

// Every function call needs an output before the next request.
function answerPending(history, error) {
  const answered = new Set(
    history.filter((i) => i.type === 'function_call_output').map((i) => i.call_id),
  );
  for (const item of history)
    if (item.type === 'function_call' && !answered.has(item.call_id))
      history.push({
        type: 'function_call_output',
        call_id: item.call_id,
        output: JSON.stringify({ ok: false, error }),
      });
}

/**
 * Runs one user turn: stream a response, run its function calls in order, and
 * repeat until a response makes no calls. Appends every item to history.
 * Never throws. Resolves to {status: 'done' | 'stopped' | 'limit' | 'error', error?, usage?},
 * with usage summed over the turn's requests when the provider reports it.
 * A tool event carries `before`, the layout snapshot, when the call changed the board.
 */
export async function runTurn({
  provider,
  model,
  tools,
  history,
  signal,
  onEvent = () => {},
  snapshot,
}) {
  const specs = toolSpecs(tools);
  const usage = { requests: 0, input: 0, cached: 0, output: 0, reasoning: 0, total: 0 };
  const finish = (result) => (usage.requests ? { ...result, usage } : result);
  for (const tool of Object.values(tools)) tool.onTurnStart?.();
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const calls = [];
      for await (const event of provider.stream({
        model,
        instructions,
        input: compactHistory(history),
        tools: specs,
        signal,
      })) {
        if (event.type === 'item') {
          history.push(event.item);
          if (event.item.type === 'function_call') calls.push(event.item);
        } else if (event.type === 'usage') {
          usage.requests++;
          for (const key of ['input', 'cached', 'output', 'reasoning', 'total'])
            usage[key] += event.usage[key] ?? 0;
        }
        onEvent(event);
      }
      if (!calls.length) return finish({ status: 'done' });
      for (const call of calls) {
        signal?.throwIfAborted();
        const before = tools[call.name]?.mutates ? snapshot?.() : undefined;
        const result = await run(tools, call);
        const changed = before !== undefined && snapshot() !== before;
        history.push({
          type: 'function_call_output',
          call_id: call.call_id,
          output: JSON.stringify(result),
        });
        onEvent({ type: 'tool', call, result, ...(changed && { before }) });
      }
    }
    return finish({ status: 'limit' });
  } catch (error) {
    const stopped = signal?.aborted;
    answerPending(
      history,
      stopped ? 'Stopped by the user.' : 'Not run because the request failed.',
    );
    if (stopped) return finish({ status: 'stopped' });
    return finish({ status: 'error', error: error?.message ?? String(error) });
  }
}
